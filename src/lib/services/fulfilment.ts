import { prisma } from "../prisma";

export interface FulfilmentTaskResult {
  externalRef?: string | null;
  status: string;
  carrierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  note?: string;
}

export interface FulfilmentProvider {
  readonly key: string;
  readonly name: string;
  readonly supportedTypes: Array<"DELIVERY" | "COLLECTION">;
  allocateAndCreateTask(params: {
    orderId: string;
    orderNumber: string;
    fulfilmentType: "DELIVERY" | "COLLECTION";
    methodCode: string;
    config?: Record<string, unknown>;
  }): Promise<FulfilmentTaskResult>;
  cancelTask(params: {
    shipmentId: string;
    externalRef?: string | null;
    reason: string;
  }): Promise<void>;
}

class ManualFulfilmentProvider implements FulfilmentProvider {
  readonly key = "manual";
  readonly name = "Manual Operations Fulfilment";
  readonly supportedTypes: Array<"DELIVERY" | "COLLECTION"> = [
    "DELIVERY",
    "COLLECTION",
  ];

  async allocateAndCreateTask(params: {
    orderNumber: string;
    fulfilmentType: "DELIVERY" | "COLLECTION";
  }): Promise<FulfilmentTaskResult> {
    return {
      externalRef: `MAN-${params.orderNumber}`,
      status: "AWAITING_FULFILMENT",
      note:
        params.fulfilmentType === "COLLECTION"
          ? "Queued for manual collection preparation."
          : "Queued for manual pick, pack, and dispatch.",
    };
  }

  async cancelTask(): Promise<void> {
    // Manual tasks are cancelled directly in the database
  }
}

class MockExternalFulfilmentProvider implements FulfilmentProvider {
  readonly key = "mock-external";
  readonly name = "Simulated External Fulfilment Provider";
  readonly supportedTypes: Array<"DELIVERY" | "COLLECTION"> = ["DELIVERY"];

  async allocateAndCreateTask(params: {
    orderNumber: string;
    config?: Record<string, unknown>;
  }): Promise<FulfilmentTaskResult> {
    if (params.config?.simulateFailure) {
      throw new Error(
        String(
          params.config.failureMessage ||
            "Simulated external fulfilment provider API timeout"
        )
      );
    }
    const trackingNumber = `MOCKTRK-${params.orderNumber.replace(/[^A-Z0-9]/gi, "")}`;
    return {
      externalRef: `EXT-${params.orderNumber}`,
      status: "PREPARING",
      carrierName: "MockExpress Logistics",
      trackingNumber,
      trackingUrl: `https://tracking.example.com/${trackingNumber}`,
      note: "Allocated via simulated external fulfilment provider.",
    };
  }

  async cancelTask(): Promise<void> {
    // Simulated cancellation acknowledgement
  }
}

const providerRegistry = new Map<string, FulfilmentProvider>();
providerRegistry.set("manual", new ManualFulfilmentProvider());
providerRegistry.set("mock-external", new MockExternalFulfilmentProvider());

export function registerFulfilmentProvider(provider: FulfilmentProvider) {
  providerRegistry.set(provider.key, provider);
}

export function getFulfilmentProvider(key: string): FulfilmentProvider {
  const provider = providerRegistry.get(key);
  if (!provider) {
    throw new Error(
      `Fulfilment provider "${key}" is not implemented or requires business configuration & credentials.`
    );
  }
  return provider;
}

export async function createFulfilmentForOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      fulfilmentMethod: { include: { provider: true } },
      shipments: true,
    },
  });

  if (!order) throw new Error("Order not found");

  // Avoid duplicate active shipments for the same order
  const existingActive = order.shipments.find(
    (s) => s.status !== "CANCELLED" && s.status !== "FAILED"
  );
  if (existingActive) return existingActive;

  const providerConfig = order.fulfilmentMethod?.provider;
  const providerKey = providerConfig?.key || "manual";
  let parsedConfig: Record<string, unknown> = {};
  if (providerConfig?.configJson) {
    try {
      parsedConfig = JSON.parse(providerConfig.configJson);
    } catch {
      parsedConfig = {};
    }
  }

  try {
    const provider = getFulfilmentProvider(providerKey);
    const result = await provider.allocateAndCreateTask({
      orderId: order.id,
      orderNumber: order.orderNumber,
      fulfilmentType:
        order.fulfilmentType === "COLLECTION" ? "COLLECTION" : "DELIVERY",
      methodCode: order.fulfilmentMethod?.code || "manual",
      config: parsedConfig,
    });

    const shipment = await prisma.$transaction(async (tx) => {
      const created = await tx.fulfilmentShipment.create({
        data: {
          orderId: order.id,
          providerKey,
          methodId: order.fulfilmentMethodId,
          externalRef: result.externalRef ?? null,
          carrierName: result.carrierName ?? null,
          trackingNumber: result.trackingNumber ?? null,
          trackingUrl: result.trackingUrl ?? null,
          status: result.status,
          notes: result.note ?? null,
          trackingEvents: {
            create: {
              status: result.status,
              description: result.note || "Fulfilment task created",
            },
          },
        },
        include: { trackingEvents: true },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          fulfilmentStatus:
            result.status === "AWAITING_FULFILMENT" ? "ALLOCATED" : result.status,
          orderStatus: "PROCESSING",
        },
      });

      return created;
    });

    return shipment;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Fulfilment provider error";

    const failedShipment = await prisma.$transaction(async (tx) => {
      const created = await tx.fulfilmentShipment.create({
        data: {
          orderId: order.id,
          providerKey,
          methodId: order.fulfilmentMethodId,
          status: "FAILED",
          failureReason: message,
          trackingEvents: {
            create: {
              status: "FAILED",
              description: `Fulfilment task failed: ${message}`,
            },
          },
        },
        include: { trackingEvents: true },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          fulfilmentStatus: "FAILED",
          orderStatus: "REQUIRES_ATTENTION",
        },
      });

      return created;
    });

    return failedShipment;
  }
}

export async function updateShipment(params: {
  shipmentId: string;
  status?: string;
  carrierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  assignedToUserId?: string | null;
  notes?: string | null;
  location?: string | null;
  eventDescription?: string | null;
  actorId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const shipment = await tx.fulfilmentShipment.findUnique({
      where: { id: params.shipmentId },
      include: { order: true },
    });
    if (!shipment) throw new Error("Shipment not found");

    const nextStatus = params.status || shipment.status;
    const now = new Date();

    const updated = await tx.fulfilmentShipment.update({
      where: { id: shipment.id },
      data: {
        status: nextStatus,
        ...(params.carrierName !== undefined ? { carrierName: params.carrierName } : {}),
        ...(params.trackingNumber !== undefined ? { trackingNumber: params.trackingNumber } : {}),
        ...(params.trackingUrl !== undefined ? { trackingUrl: params.trackingUrl } : {}),
        ...(params.assignedToUserId !== undefined ? { assignedToUserId: params.assignedToUserId } : {}),
        ...(params.notes !== undefined ? { notes: params.notes } : {}),
        ...(nextStatus === "DISPATCHED" && !shipment.dispatchedAt ? { dispatchedAt: now } : {}),
        ...(nextStatus === "DELIVERED" && !shipment.deliveredAt ? { deliveredAt: now } : {}),
        ...(nextStatus === "COLLECTED" && !shipment.collectedAt ? { collectedAt: now } : {}),
        trackingEvents: {
          create: {
            status: nextStatus,
            location: params.location ?? null,
            description:
              params.eventDescription ||
              `Fulfilment status updated to ${nextStatus.replace(/_/g, " ")}`,
          },
        },
      },
      include: { trackingEvents: { orderBy: { occurredAt: "desc" } } },
    });

    const isCompleted = nextStatus === "DELIVERED" || nextStatus === "COLLECTED";
    const orderFulfilmentStatus =
      nextStatus === "AWAITING_FULFILMENT" ? "ALLOCATED" : nextStatus;

    await tx.order.update({
      where: { id: shipment.orderId },
      data: {
        fulfilmentStatus: orderFulfilmentStatus,
        ...(isCompleted
          ? { orderStatus: "COMPLETED", completedAt: now }
          : nextStatus === "FAILED"
          ? { orderStatus: "REQUIRES_ATTENTION" }
          : {}),
      },
    });

    if (shipment.order.userId || shipment.order.guestEmail) {
      await tx.notification.create({
        data: {
          userId: shipment.order.userId,
          email: shipment.order.guestEmail,
          type: "ORDER_FULFILMENT_UPDATED",
          title: `Order ${shipment.order.orderNumber} — ${nextStatus.replace(/_/g, " ")}`,
          message:
            params.eventDescription ||
            (params.trackingNumber
              ? `Tracking number: ${params.trackingNumber}`
              : `Your order fulfilment status is now ${nextStatus.replace(/_/g, " ")}.`),
          linkUrl: `/account/orders/${shipment.order.orderNumber}`,
        },
      });
    }

    if (params.actorId) {
      await tx.auditLog.create({
        data: {
          actorId: params.actorId,
          action: "FULFILMENT_UPDATED",
          entityType: "FulfilmentShipment",
          entityId: shipment.id,
          detailsJson: JSON.stringify({
            orderNumber: shipment.order.orderNumber,
            status: nextStatus,
            trackingNumber: params.trackingNumber,
          }),
        },
      });
    }

    return updated;
  });
}

export async function retryFailedShipment(
  shipmentId: string,
  options?: { fallbackToManual?: boolean; actorId?: string | null }
) {
  const shipment = await prisma.fulfilmentShipment.findUnique({
    where: { id: shipmentId },
    include: {
      order: { include: { fulfilmentMethod: { include: { provider: true } } } },
    },
  });
  if (!shipment) throw new Error("Shipment not found");
  if (shipment.status !== "FAILED") {
    throw new Error("Only FAILED fulfilment tasks can be retried");
  }

  const providerKey = options?.fallbackToManual
    ? "manual"
    : shipment.providerKey;
  const providerConfig = await prisma.fulfilmentProviderConfig.findUnique({
    where: { key: providerKey },
  });
  let parsedConfig: Record<string, unknown> = {};
  if (providerConfig?.configJson) {
    try {
      parsedConfig = JSON.parse(providerConfig.configJson);
    } catch {
      parsedConfig = {};
    }
  }

  try {
    const provider = getFulfilmentProvider(providerKey);
    const result = await provider.allocateAndCreateTask({
      orderId: shipment.order.id,
      orderNumber: shipment.order.orderNumber,
      fulfilmentType:
        shipment.order.fulfilmentType === "COLLECTION" ? "COLLECTION" : "DELIVERY",
      methodCode: shipment.order.fulfilmentMethod?.code || "manual",
      config: parsedConfig,
    });

    return prisma.$transaction(async (tx) => {
      const updated = await tx.fulfilmentShipment.update({
        where: { id: shipment.id },
        data: {
          providerKey,
          externalRef: result.externalRef ?? null,
          carrierName: result.carrierName ?? null,
          trackingNumber: result.trackingNumber ?? null,
          trackingUrl: result.trackingUrl ?? null,
          status: result.status,
          failureReason: null,
          retryCount: shipment.retryCount + 1,
          trackingEvents: {
            create: {
              status: result.status,
              description: options?.fallbackToManual
                ? "Retried using manual fulfilment fallback"
                : "Retry succeeded with fulfilment provider",
            },
          },
        },
        include: { trackingEvents: true },
      });

      await tx.order.update({
        where: { id: shipment.orderId },
        data: {
          fulfilmentStatus:
            result.status === "AWAITING_FULFILMENT" ? "ALLOCATED" : result.status,
          orderStatus: "PROCESSING",
        },
      });

      return updated;
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Fulfilment retry failed";
    return prisma.fulfilmentShipment.update({
      where: { id: shipment.id },
      data: {
        retryCount: shipment.retryCount + 1,
        failureReason: message,
        trackingEvents: {
          create: {
            status: "FAILED",
            description: `Retry #${shipment.retryCount + 1} failed: ${message}`,
          },
        },
      },
      include: { trackingEvents: true },
    });
  }
}
