import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { updateStoreConfig } from "@/lib/config";
import { createProductWithInventory } from "@/lib/services/catalogue";
import {
  addItemToCart,
  applyCartDiscount,
  getHydratedCart,
  getOrCreateCart,
  removeCartItem,
  updateCartItem,
} from "@/lib/services/cart";
import {
  adjustInventory,
  computeAvailableQty,
  InsufficientStockError,
  releaseExpiredReservations,
} from "@/lib/services/inventory";
import { calculateDeliveryFee, priceCartItems } from "@/lib/services/pricing";
import { cancelOrder, createOrderFromCheckout } from "@/lib/services/orders";
import { processPaymentWebhook } from "@/lib/services/payments";
import {
  retryFailedShipment,
  updateShipment,
} from "@/lib/services/fulfilment";
import {
  createReturnRequest,
  inspectReturnItemAndUpdateRequest,
  processReturnRefund,
  reviewReturnRequest,
} from "@/lib/services/returns";

describe("CRaTe Physical E-Commerce Platform — Complete 21-Scenario Suite", () => {
  let adminUserId: string;
  let customerUserId: string;
  let deliveryMethodId: string;
  let collectionMethodId: string;
  let externalMockMethodId: string;

  beforeAll(async () => {
    await updateStoreConfig({
      storeName: "CRaTe Test",
      defaultCurrency: "USD",
      taxRateBps: 1000, // 10% for easy math checks
      guestCheckoutEnabled: true,
      preordersEnabled: true,
      deliveryEnabled: true,
      collectionEnabled: true,
      exchangesEnabled: true,
      reservationTtlMinutes: 15,
      returnWindowDays: 30,
      paymentProvider: "mock",
    });

    const admin = await prisma.user.create({
      data: {
        email: "admin-test@crate.shop",
        passwordHash: "hash",
        fullName: "Test Admin",
        role: "SUPER_ADMIN",
      },
    });
    adminUserId = admin.id;

    const customer = await prisma.user.create({
      data: {
        email: "buyer@example.com",
        passwordHash: "hash",
        fullName: "Test Buyer",
        role: "CUSTOMER",
      },
    });
    customerUserId = customer.id;

    const manualProv = await prisma.fulfilmentProviderConfig.create({
      data: {
        key: "manual",
        name: "Manual Fulfilment",
        type: "MANUAL",
        isEnabled: true,
      },
    });

    const mockExtProv = await prisma.fulfilmentProviderConfig.create({
      data: {
        key: "mock-external",
        name: "Simulated External Provider",
        type: "COURIER",
        isEnabled: true,
        configJson: JSON.stringify({ simulateFailure: true }),
      },
    });

    const stdDelivery = await prisma.fulfilmentMethod.create({
      data: {
        code: "std-delivery",
        name: "Standard Delivery",
        fulfilmentType: "DELIVERY",
        providerId: manualProv.id,
        baseFeeCents: 1000,
        freeThresholdCents: 15000,
        estimatedWindow: "3-5 days",
      },
    });
    deliveryMethodId = stdDelivery.id;

    const collection = await prisma.fulfilmentMethod.create({
      data: {
        code: "click-collect",
        name: "Click & Collect",
        fulfilmentType: "COLLECTION",
        providerId: manualProv.id,
        baseFeeCents: 0,
        collectionLocationJson: JSON.stringify({ name: "Main Counter" }),
        collectionInstructions: "Bring photo ID",
      },
    });
    collectionMethodId = collection.id;

    const extMethod = await prisma.fulfilmentMethod.create({
      data: {
        code: "external-courier",
        name: "External Mock Courier",
        fulfilmentType: "DELIVERY",
        providerId: mockExtProv.id,
        baseFeeCents: 1500,
      },
    });
    externalMockMethodId = extMethod.id;

    await prisma.deliveryZone.create({
      data: {
        name: "Domestic US",
        countriesJson: JSON.stringify(["US"]),
        rates: {
          create: [
            { name: "US Standard", minSubtotalCents: 0, maxSubtotalCents: 14999, feeCents: 800 },
            { name: "US Free", minSubtotalCents: 15000, maxSubtotalCents: null, feeCents: 0 },
          ],
        },
      },
    });

    await prisma.deliveryZone.create({
      data: {
        name: "International",
        countriesJson: JSON.stringify(["GB", "CA"]),
        rates: {
          create: [
            { name: "Intl Tracked", minSubtotalCents: 0, maxSubtotalCents: null, feeCents: 2500 },
          ],
        },
      },
    });

    await prisma.discountCode.create({
      data: {
        code: "SAVE10",
        discountType: "PERCENTAGE",
        value: 10,
        minOrderCents: 2000,
        isActive: true,
      },
    });
  });

  it("1 & 2. Creates simple and multi-variant products with inventory and ledger entries", async () => {
    const simple = await createProductWithInventory({
      name: "Machined Pen",
      slug: "machined-pen",
      shortDescription: "Solid brass pen",
      fullDescription: "CNC machined solid brass writing instrument.",
      sku: "PEN-001",
      basePriceCents: 5000,
      salePriceCents: 4000,
      publicationStatus: "PUBLISHED",
      initialStock: 10,
      unitCostCents: 1500,
      actorId: adminUserId,
    });
    expect(simple.productType).toBe("SIMPLE");
    expect(simple.inventoryItems[0].stockQty).toBe(10);

    const variantProd = await createProductWithInventory({
      name: "Modular Backpack",
      slug: "modular-backpack",
      shortDescription: "Weatherproof pack",
      fullDescription: "Ballistic nylon pack.",
      sku: "BAG-001",
      productType: "VARIANT",
      basePriceCents: 12000,
      publicationStatus: "PUBLISHED",
      variants: [
        { sku: "BAG-001-BLK", title: "Matte Black", basePriceCents: 12000, initialStock: 5 },
        { sku: "BAG-001-OLV", title: "Field Olive", basePriceCents: 13000, initialStock: 2 },
      ],
      actorId: adminUserId,
    });
    expect(variantProd.variants).toHaveLength(2);
    expect(variantProd.inventoryItems).toHaveLength(2);
  });

  it("3 & 14. Calculates server-side prices, discounts, tax, and zone delivery fees", async () => {
    const pen = await prisma.product.findUniqueOrThrow({ where: { slug: "machined-pen" } });

    // 2 pens at sale price $40 = $80 subtotal; SAVE10 = -$8; US delivery = $8; tax 10% of $72 = $7.20; total = $87.20
    const pricedUS = await priceCartItems(
      [{ productId: pen.id, variantId: null, quantity: 2 }],
      { discountCode: "SAVE10", fulfilmentMethodId: deliveryMethodId, countryCode: "US" }
    );
    expect(pricedUS.subtotalCents).toBe(8000);
    expect(pricedUS.discountCents).toBe(800);
    expect(pricedUS.deliveryFeeCents).toBe(800);
    expect(pricedUS.taxCents).toBe(720);
    expect(pricedUS.totalCents).toBe(8720);

    // International delivery fee
    const intlFee = await calculateDeliveryFee({
      fulfilmentMethodId: deliveryMethodId,
      countryCode: "GB",
      subtotalCents: 8000,
    });
    expect(intlFee.deliveryFeeCents).toBe(2500);

    // Free shipping threshold ($150+)
    const freeFee = await calculateDeliveryFee({
      fulfilmentMethodId: deliveryMethodId,
      countryCode: "US",
      subtotalCents: 16000,
    });
    expect(freeFee.deliveryFeeCents).toBe(0);
  });

  it("4 & 5. Persists guest & user carts, updates quantities, switches variants, and merges on sign-in", async () => {
    const bag = await prisma.product.findUniqueOrThrow({
      where: { slug: "modular-backpack" },
      include: { variants: true },
    });
    const guestToken = "guest-session-token-123";
    const guestCart = await getOrCreateCart({ guestToken });

    let hydrated = await addItemToCart({
      cartId: guestCart.id,
      productId: bag.id,
      variantId: bag.variants[0].id,
      quantity: 1,
    });
    expect(hydrated?.itemCount).toBe(1);

    // Update quantity and switch variant
    const itemId = hydrated!.items[0].id;
    hydrated = await updateCartItem({
      cartId: guestCart.id,
      cartItemId: itemId,
      quantity: 2,
      variantId: bag.variants[1].id,
    });
    expect(hydrated?.itemCount).toBe(2);
    expect(hydrated?.items[0].variantId).toBe(bag.variants[1].id);

    // Apply discount code
    hydrated = await applyCartDiscount(guestCart.id, "SAVE10");
    expect(hydrated?.discountCode).toBe("SAVE10");

    // Merge guest cart into authenticated user cart
    const userCart = await getOrCreateCart({ userId: customerUserId, guestToken });
    const merged = await getHydratedCart(userCart.id);
    expect(merged?.itemCount).toBe(2);

    // Remove item
    const cleared = await removeCartItem(userCart.id, merged!.items[0].id);
    expect(cleared?.itemCount).toBe(0);
  });

  it("6 & 7. Prevents overselling under concurrent purchases for the final available unit", async () => {
    const rare = await createProductWithInventory({
      name: "Limited Edition Clock",
      slug: "limited-clock",
      shortDescription: "Only 1 unit",
      fullDescription: "Single unit concurrency test product.",
      sku: "CLK-LAST-1",
      basePriceCents: 20000,
      publicationStatus: "PUBLISHED",
      initialStock: 1,
    });

    const checkoutPayload = (email: string) => ({
      guestEmail: email,
      customerName: email,
      fulfilmentMethodId: deliveryMethodId,
      deliveryAddress: {
        line1: "1 Main St",
        city: "SF",
        postalCode: "94105",
        countryCode: "US",
      },
      items: [{ productId: rare.id, variantId: null, quantity: 1 }],
    });

    // Fire two concurrent checkouts for the last unit
    const results = await Promise.allSettled([
      createOrderFromCheckout(checkoutPayload("buyer1@example.com")),
      createOrderFromCheckout(checkoutPayload("buyer2@example.com")),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      InsufficientStockError
    );

    const inv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: rare.id },
    });
    expect(inv.stockQty).toBe(1);
    expect(inv.reservedQty).toBe(1);
    expect(computeAvailableQty(inv)).toBe(0);
  });

  it("8. Releases expired stock reservations back to available inventory", async () => {
    const expProd = await createProductWithInventory({
      name: "Expiry Test Mug",
      slug: "expiry-mug",
      shortDescription: "Mug",
      fullDescription: "Mug",
      sku: "MUG-EXP-1",
      basePriceCents: 3000,
      publicationStatus: "PUBLISHED",
      initialStock: 3,
    });

    const { order } = await createOrderFromCheckout({
      guestEmail: "expire@example.com",
      customerName: "Expire Buyer",
      fulfilmentMethodId: collectionMethodId,
      items: [{ productId: expProd.id, quantity: 2 }],
    });

    // Backdate reservation expiry to the past
    await prisma.stockReservation.updateMany({
      where: { orderId: order.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const released = await releaseExpiredReservations();
    expect(released).toBeGreaterThanOrEqual(1);

    const inv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: expProd.id },
    });
    expect(inv.reservedQty).toBe(0);
    expect(computeAvailableQty(inv)).toBe(3);

    const updatedOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(updatedOrder.orderStatus).toBe("CANCELLED");
  });

  it("9. Releases reserved stock when payment fails via webhook", async () => {
    const prod = await createProductWithInventory({
      name: "Desk Pad",
      slug: "desk-pad-fail",
      shortDescription: "Wool desk pad",
      fullDescription: "Wool desk pad",
      sku: "PAD-FAIL-1",
      basePriceCents: 6000,
      publicationStatus: "PUBLISHED",
      initialStock: 4,
    });

    const { order, payment } = await createOrderFromCheckout({
      guestEmail: "fail@example.com",
      customerName: "Declined Buyer",
      fulfilmentMethodId: collectionMethodId,
      items: [{ productId: prod.id, quantity: 2 }],
    });

    await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_fail_001",
      eventType: "payment.failed",
      providerRef: payment.transaction.providerRef!,
      failureReason: "Insufficient funds",
    });

    const inv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: prod.id },
    });
    expect(inv.reservedQty).toBe(0);
    expect(computeAvailableQty(inv)).toBe(4);

    const ord = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(ord.paymentStatus).toBe("FAILED");
    expect(ord.orderStatus).toBe("CANCELLED");
  });

  it("10, 11, 16 & 21. Handles successful payment, duplicate webhook idempotency, manual fulfilment & shipment tracking", async () => {
    const prod = await createProductWithInventory({
      name: "Aluminum Stand",
      slug: "alu-stand",
      shortDescription: "Laptop stand",
      fullDescription: "Laptop stand",
      sku: "STD-001",
      basePriceCents: 9000,
      publicationStatus: "PUBLISHED",
      initialStock: 5,
    });

    const { order, payment } = await createOrderFromCheckout({
      userId: customerUserId,
      customerName: "Test Buyer",
      fulfilmentMethodId: deliveryMethodId,
      deliveryAddress: {
        line1: "420 Market St",
        city: "SF",
        postalCode: "94105",
        countryCode: "US",
      },
      items: [{ productId: prod.id, quantity: 2 }],
    });

    // First webhook
    const first = await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_dup_test_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });
    expect(first.processed).toBe(true);
    expect(first.duplicate).toBe(false);

    // Duplicate webhook with same eventId must be ignored
    const second = await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_dup_test_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });
    expect(second.duplicate).toBe(true);

    // Stock converted once: 5 -> 3 on-hand, 0 reserved, 2 sold
    const inv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: prod.id },
    });
    expect(inv.stockQty).toBe(3);
    expect(inv.reservedQty).toBe(0);
    expect(inv.soldQty).toBe(2);

    // Manual fulfilment lifecycle
    const shipment = await prisma.fulfilmentShipment.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(shipment.providerKey).toBe("manual");

    await updateShipment({
      shipmentId: shipment.id,
      status: "DISPATCHED",
      carrierName: "CRaTe Local",
      trackingNumber: "TRK-998877",
      actorId: adminUserId,
    });

    const delivered = await updateShipment({
      shipmentId: shipment.id,
      status: "DELIVERED",
      eventDescription: "Signed at reception",
      actorId: adminUserId,
    });
    expect(delivered.status).toBe("DELIVERED");
    expect(delivered.trackingEvents.length).toBeGreaterThanOrEqual(3);

    const finalOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(finalOrder.orderStatus).toBe("COMPLETED");
    expect(finalOrder.fulfilmentStatus).toBe("DELIVERED");
  });

  it("12. Cancels a paid pre-dispatch order, issues refund, and restocks inventory", async () => {
    const prod = await createProductWithInventory({
      name: "Cancelable Lamp",
      slug: "cancel-lamp",
      shortDescription: "Lamp",
      fullDescription: "Lamp",
      sku: "LMP-CAN-1",
      basePriceCents: 10000,
      publicationStatus: "PUBLISHED",
      initialStock: 4,
    });

    const { order, payment } = await createOrderFromCheckout({
      userId: customerUserId,
      customerName: "Test Buyer",
      fulfilmentMethodId: collectionMethodId,
      items: [{ productId: prod.id, quantity: 1 }],
    });

    await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_can_paid_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });

    const { order: cancelled, refund } = await cancelOrder({
      orderId: order.id,
      reason: "Customer requested cancellation before preparation",
      actorId: adminUserId,
    });

    expect(cancelled.orderStatus).toBe("CANCELLED");
    expect(cancelled.paymentStatus).toBe("REFUNDED");
    expect(refund?.status).toBe("SUCCEEDED");

    const inv = await prisma.inventoryItem.findFirstOrThrow({
      where: { productId: prod.id },
    });
    expect(inv.stockQty).toBe(4);
    expect(inv.soldQty).toBe(0);
  });

  it("13. Records manual inventory adjustments and damage quarantine in immutable ledger", async () => {
    const pen = await prisma.product.findUniqueOrThrow({
      where: { slug: "machined-pen" },
      include: { inventoryItems: true },
    });
    const invId = pen.inventoryItems[0].id;

    const received = await adjustInventory({
      inventoryItemId: invId,
      adjustmentQty: 5,
      movementType: "RECEIVE",
      reason: "Supplier batch #42",
      actorId: adminUserId,
    });
    expect(received.inventory.stockQty).toBe(15);

    const damaged = await adjustInventory({
      inventoryItemId: invId,
      adjustmentQty: 2,
      movementType: "DAMAGE",
      reason: "Scratched during handling",
      actorId: adminUserId,
    });
    expect(damaged.inventory.damagedQty).toBe(2);
    expect(computeAvailableQty(damaged.inventory)).toBe(13);
  });

  it("15. Processes Click & Collect orders without dispatch states", async () => {
    const pen = await prisma.product.findUniqueOrThrow({ where: { slug: "machined-pen" } });
    const { order, payment } = await createOrderFromCheckout({
      userId: customerUserId,
      customerName: "Collector",
      fulfilmentMethodId: collectionMethodId,
      items: [{ productId: pen.id, quantity: 1 }],
    });
    expect(order.deliveryFeeCents).toBe(0);
    expect(order.fulfilmentType).toBe("COLLECTION");

    await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_col_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });

    const shipment = await prisma.fulfilmentShipment.findFirstOrThrow({
      where: { orderId: order.id },
    });
    await updateShipment({
      shipmentId: shipment.id,
      status: "READY_FOR_COLLECTION",
      actorId: adminUserId,
    });
    await updateShipment({
      shipmentId: shipment.id,
      status: "COLLECTED",
      actorId: adminUserId,
    });

    const completed = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(completed.fulfilmentStatus).toBe("COLLECTED");
    expect(completed.orderStatus).toBe("COMPLETED");
  });

  it("17, 18 & 19. Handles return requests, explicit inspection before restocking, and adapter refund", async () => {
    const prod = await createProductWithInventory({
      name: "Returnable Kettle",
      slug: "return-kettle",
      shortDescription: "Kettle",
      fullDescription: "Kettle",
      sku: "KTL-RET-1",
      basePriceCents: 7500,
      publicationStatus: "PUBLISHED",
      initialStock: 5,
    });

    const { order, payment } = await createOrderFromCheckout({
      userId: customerUserId,
      customerName: "Return Buyer",
      fulfilmentMethodId: collectionMethodId,
      items: [{ productId: prod.id, quantity: 2 }],
    });

    await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_ret_paid_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });

    // Stock is now 3 on-hand
    let inv = await prisma.inventoryItem.findFirstOrThrow({ where: { productId: prod.id } });
    expect(inv.stockQty).toBe(3);

    // Submit return request for 1 unit
    const retReq = await createReturnRequest({
      orderId: order.id,
      userId: customerUserId,
      reason: "Changed mind",
      evidenceUrls: ["https://example.com/photo1.jpg"],
      items: [{ orderItemId: order.items[0].id, quantity: 1 }],
    });
    expect(retReq.status).toBe("REQUESTED");

    // Verify stock did NOT automatically restock!
    inv = await prisma.inventoryItem.findFirstOrThrow({ where: { productId: prod.id } });
    expect(inv.stockQty).toBe(3);

    // Approve return
    await reviewReturnRequest({
      returnRequestId: retReq.id,
      decision: "APPROVED",
      reviewerUserId: adminUserId,
    });

    // Inspect and approve restocking
    await inspectReturnItemAndUpdateRequest({
      returnItemId: retReq.items[0].id,
      condition: "LIKE_NEW",
      restockDecision: "RESTOCKED",
      inspectionNotes: "Unopened packaging",
      inspectedByUserId: adminUserId,
    });

    // NOW stock increases from 3 -> 4
    inv = await prisma.inventoryItem.findFirstOrThrow({ where: { productId: prod.id } });
    expect(inv.stockQty).toBe(4);

    // Process refund through payment adapter
    const refund = await processReturnRefund({
      returnRequestId: retReq.id,
      processedByUserId: adminUserId,
    });
    expect(refund.status).toBe("SUCCEEDED");
    expect(refund.amountCents).toBe(7500);

    const updatedOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(updatedOrder.paymentStatus).toBe("PARTIALLY_REFUNDED");
  });

  it("20. Handles fulfilment provider failure without rolling back payment and recovers via retry/manual fallback", async () => {
    const pen = await prisma.product.findUniqueOrThrow({ where: { slug: "machined-pen" } });

    const { order, payment } = await createOrderFromCheckout({
      userId: customerUserId,
      customerName: "External Fail Buyer",
      fulfilmentMethodId: externalMockMethodId,
      deliveryAddress: {
        line1: "99 Test Blvd",
        city: "SF",
        postalCode: "94105",
        countryCode: "US",
      },
      items: [{ productId: pen.id, quantity: 1 }],
    });

    // Payment succeeds even though external fulfilment provider simulates failure
    await processPaymentWebhook({
      provider: "mock",
      eventId: "evt_ext_fail_1",
      eventType: "payment.succeeded",
      providerRef: payment.transaction.providerRef!,
    });

    const failedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { shipments: true },
    });
    expect(failedOrder.paymentStatus).toBe("PAID");
    expect(failedOrder.fulfilmentStatus).toBe("FAILED");
    expect(failedOrder.orderStatus).toBe("REQUIRES_ATTENTION");
    expect(failedOrder.shipments[0].status).toBe("FAILED");

    // Admin retries by falling back to manual fulfilment
    const recovered = await retryFailedShipment(failedOrder.shipments[0].id, {
      fallbackToManual: true,
      actorId: adminUserId,
    });
    expect(recovered.providerKey).toBe("manual");
    expect(recovered.status).toBe("AWAITING_FULFILMENT");
    expect(recovered.retryCount).toBe(1);
  });
});
