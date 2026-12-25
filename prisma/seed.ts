import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CRaTe Physical E-Commerce database...");

  // 1. Default Store Configuration
  const settings: Record<string, unknown> = {
    storeName: "CRaTe",
    defaultCurrency: "USD",
    taxRateBps: 800,
    guestCheckoutEnabled: true,
    preordersEnabled: true,
    deliveryEnabled: true,
    collectionEnabled: true,
    exchangesEnabled: true,
    reservationTtlMinutes: 15,
    returnWindowDays: 30,
    paymentProvider: "mock",
  };

  for (const [key, value] of Object.entries(settings)) {
    await prisma.storeSetting.upsert({
      where: { key },
      create: { key, valueJson: JSON.stringify(value) },
      update: { valueJson: JSON.stringify(value) },
    });
  }

  // 2. Users (Admin, Staff, Customer)
  const adminPasswordHash = await bcrypt.hash("Admin123!", 10);
  const customerPasswordHash = await bcrypt.hash("Customer123!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@crate.shop" },
    create: {
      email: "admin@crate.shop",
      passwordHash: adminPasswordHash,
      fullName: "CRaTe Operations Admin",
      phone: "+1-555-0100",
      role: "SUPER_ADMIN",
    },
    update: {},
  });

  await prisma.user.upsert({
    where: { email: "staff@crate.shop" },
    create: {
      email: "staff@crate.shop",
      passwordHash: adminPasswordHash,
      fullName: "Fulfilment Coordinator",
      phone: "+1-555-0101",
      role: "OPERATIONS_STAFF",
    },
    update: { role: "OPERATIONS_STAFF" },
  });

  await prisma.user.upsert({
    where: { email: "support@crate.shop" },
    create: {
      email: "support@crate.shop",
      passwordHash: adminPasswordHash,
      fullName: "Support Specialist",
      phone: "+1-555-0102",
      role: "SUPPORT_AGENT",
    },
    update: { role: "SUPPORT_AGENT" },
  });

  await prisma.user.upsert({
    where: { email: "manager@crate.shop" },
    create: {
      email: "manager@crate.shop",
      passwordHash: adminPasswordHash,
      fullName: "Operations Manager",
      phone: "+1-555-0103",
      role: "MANAGER",
    },
    update: { role: "MANAGER" },
  });

  const customer = await prisma.user.upsert({
    where: { email: "alex@example.com" },
    create: {
      email: "alex@example.com",
      passwordHash: customerPasswordHash,
      fullName: "Alex Morgan",
      phone: "+1-555-0199",
      role: "CUSTOMER",
    },
    update: {},
  });

  // Saved address for demo customer
  const existingAddr = await prisma.customerAddress.findFirst({
    where: { userId: customer.id },
  });
  if (!existingAddr) {
    await prisma.customerAddress.create({
      data: {
        userId: customer.id,
        label: "Home",
        recipientName: "Alex Morgan",
        phone: "+1-555-0199",
        line1: "420 Market Street, Suite 4B",
        city: "San Francisco",
        stateProvince: "CA",
        postalCode: "94105",
        countryCode: "US",
        isDefaultShip: true,
        isDefaultBill: true,
      },
    });
  }

  // 3. Default Inventory Location
  const mainLocation = await prisma.inventoryLocation.upsert({
    where: { code: "MAIN-01" },
    create: {
      code: "MAIN-01",
      name: "Primary Fulfilment Stockroom",
      addressJson: JSON.stringify({
        line1: "100 Commerce Way",
        city: "San Francisco",
        stateProvince: "CA",
        postalCode: "94107",
        countryCode: "US",
      }),
      isDefault: true,
      isActive: true,
    },
    update: {},
  });

  // 4. Fulfilment Providers, Methods, Delivery Zones & Rates
  const manualProvider = await prisma.fulfilmentProviderConfig.upsert({
    where: { key: "manual" },
    create: {
      key: "manual",
      name: "Manual Operations Fulfilment",
      type: "MANUAL",
      isEnabled: true,
      requiresCredentials: false,
      configJson: JSON.stringify({
        description: "In-house staff prepare, dispatch, or release collection orders via Admin.",
      }),
    },
    update: {},
  });

  await prisma.fulfilmentProviderConfig.upsert({
    where: { key: "mock-external" },
    create: {
      key: "mock-external",
      name: "Simulated External Fulfilment Provider",
      type: "COURIER",
      isEnabled: true,
      requiresCredentials: false,
      configJson: JSON.stringify({
        description: "Test adapter simulating external courier/warehouse API dispatch and tracking.",
      }),
    },
    update: {},
  });

  await prisma.fulfilmentProviderConfig.upsert({
    where: { key: "courier-placeholder" },
    create: {
      key: "courier-placeholder",
      name: "External Courier Integration (Pending Business Decision)",
      type: "COURIER",
      isEnabled: false,
      requiresCredentials: true,
      configJson: JSON.stringify({
        status: "Awaiting carrier selection and API credentials.",
      }),
    },
    update: {},
  });

  await prisma.fulfilmentProviderConfig.upsert({
    where: { key: "wms-placeholder" },
    create: {
      key: "wms-placeholder",
      name: "3PL / Warehouse Management System (Pending Business Decision)",
      type: "WAREHOUSE",
      isEnabled: false,
      requiresCredentials: true,
      configJson: JSON.stringify({
        status: "Awaiting warehouse partner selection and API credentials.",
      }),
    },
    update: {},
  });

  await prisma.fulfilmentMethod.upsert({
    where: { code: "standard-delivery" },
    create: {
      code: "standard-delivery",
      name: "Standard Delivery",
      description: "Tracked ground delivery to your door.",
      fulfilmentType: "DELIVERY",
      providerId: manualProvider.id,
      baseFeeCents: 995,
      freeThresholdCents: 15000,
      estimatedWindow: "3–5 business days",
      isEnabled: true,
      sortOrder: 1,
    },
    update: {},
  });

  await prisma.fulfilmentMethod.upsert({
    where: { code: "express-delivery" },
    create: {
      code: "express-delivery",
      name: "Express Delivery",
      description: "Priority air/courier delivery with end-to-end tracking.",
      fulfilmentType: "DELIVERY",
      providerId: manualProvider.id,
      baseFeeCents: 2495,
      freeThresholdCents: null,
      estimatedWindow: "1–2 business days",
      isEnabled: true,
      sortOrder: 2,
    },
    update: {},
  });

  await prisma.fulfilmentMethod.upsert({
    where: { code: "store-collection" },
    create: {
      code: "store-collection",
      name: "Click & Collect — Main Counter",
      description: "Collect your order directly from our dispatch counter.",
      fulfilmentType: "COLLECTION",
      providerId: manualProvider.id,
      baseFeeCents: 0,
      freeThresholdCents: null,
      estimatedWindow: "Ready within 4 business hours",
      collectionLocationJson: JSON.stringify({
        name: "CRaTe Main Collection Counter",
        line1: "100 Commerce Way, Bay 2",
        city: "San Francisco",
        stateProvince: "CA",
        postalCode: "94107",
        hours: "Mon–Sat 09:00–18:00",
      }),
      collectionInstructions:
        "Bring your order number and a valid photo ID. Wait for your 'Ready for Collection' notification before travelling.",
      isEnabled: true,
      sortOrder: 3,
    },
    update: {},
  });

  const domesticZone = await prisma.deliveryZone.findFirst({
    where: { name: "Domestic (US)" },
  });
  if (!domesticZone) {
    await prisma.deliveryZone.create({
      data: {
        name: "Domestic (US)",
        countriesJson: JSON.stringify(["US"]),
        isActive: true,
        rates: {
          create: [
            {
              name: "Standard Ground",
              minSubtotalCents: 0,
              maxSubtotalCents: 14999,
              feeCents: 995,
              estimatedWindow: "3–5 business days",
            },
            {
              name: "Free Standard Ground ($150+)",
              minSubtotalCents: 15000,
              maxSubtotalCents: null,
              feeCents: 0,
              estimatedWindow: "3–5 business days",
            },
          ],
        },
      },
    });
  }

  const intlZone = await prisma.deliveryZone.findFirst({
    where: { name: "International (CA, UK, EU)" },
  });
  if (!intlZone) {
    await prisma.deliveryZone.create({
      data: {
        name: "International (CA, UK, EU)",
        countriesJson: JSON.stringify(["CA", "GB", "DE", "FR", "NL", "AU", "ZA"]),
        isActive: true,
        rates: {
          create: [
            {
              name: "International Tracked",
              minSubtotalCents: 0,
              maxSubtotalCents: null,
              feeCents: 2995,
              estimatedWindow: "6–10 business days",
            },
          ],
        },
      },
    });
  }

  // 5. Categories & Brands
  const categories = [
    {
      name: "Workspace & Desk",
      slug: "workspace-desk",
      description: "Precision-built desk mats, monitor stands, lamps, and modular organizers.",
      imageUrl: "https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=900&q=80",
      sortOrder: 1,
    },
    {
      name: "Carry & Travel",
      slug: "carry-travel",
      description: "Weatherproof packs, modular tech pouches, and everyday carry gear.",
      imageUrl: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
      sortOrder: 2,
    },
    {
      name: "Home & Living",
      slug: "home-living",
      description: "Architectural homewares, stoneware, and durable kitchen essentials.",
      imageUrl: "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=80",
      sortOrder: 3,
    },
    {
      name: "Audio & Tech",
      slug: "audio-tech",
      description: "Tactile mechanical accessories, acoustic speakers, and charging docks.",
      imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
      sortOrder: 4,
    },
  ];

  const catMap: Record<string, string> = {};
  for (const cat of categories) {
    const created = await prisma.productCategory.upsert({
      where: { slug: cat.slug },
      create: cat,
      update: {},
    });
    catMap[cat.slug] = created.id;
  }

  const brands = [
    { name: "CRaTe Studio", slug: "crate-studio", description: "Signature in-house physical goods engineered for longevity." },
    { name: "Nordic Form", slug: "nordic-form", description: "Minimalist Scandinavian industrial design." },
    { name: "Fieldwork Co.", slug: "fieldwork-co", description: "Rugged carry and utility hardware." },
  ];

  const brandMap: Record<string, string> = {};
  for (const b of brands) {
    const created = await prisma.brand.upsert({
      where: { slug: b.slug },
      create: b,
      update: {},
    });
    brandMap[b.slug] = created.id;
  }

  // 6. Product Attributes
  const colorAttr = await prisma.productAttribute.upsert({
    where: { slug: "colour" },
    create: { name: "Colour", slug: "colour" },
    update: {},
  });
  const sizeAttr = await prisma.productAttribute.upsert({
    where: { slug: "size" },
    create: { name: "Size", slug: "size" },
    update: {},
  });
  const materialAttr = await prisma.productAttribute.upsert({
    where: { slug: "material" },
    create: { name: "Material", slug: "material" },
    update: {},
  });

  const attrVal = async (attributeId: string, value: string, slug: string) =>
    prisma.productAttributeValue.upsert({
      where: { attributeId_slug: { attributeId, slug } },
      create: { attributeId, value, slug },
      update: {},
    });

  const blackVal = await attrVal(colorAttr.id, "Matte Black", "matte-black");
  const sandVal = await attrVal(colorAttr.id, "Warm Sand", "warm-sand");
  const oliveVal = await attrVal(colorAttr.id, "Field Olive", "field-olive");
  const stdSizeVal = await attrVal(sizeAttr.id, "Standard", "standard");
  const lgSizeVal = await attrVal(sizeAttr.id, "Large", "large");
  const walnutVal = await attrVal(materialAttr.id, "American Walnut", "american-walnut");
  const oakVal = await attrVal(materialAttr.id, "White Oak", "white-oak");

  // 7. Products + Variants + Inventory + Ledger
  // Product 1: Variant product (Modular Desk Shelf)
  let deskShelf = await prisma.product.findUnique({ where: { slug: "modular-desk-shelf" } });
  if (!deskShelf) {
    deskShelf = await prisma.product.create({
      data: {
        name: "Modular Hardwood Desk Shelf",
        slug: "modular-desk-shelf",
        shortDescription: "CNC-milled hardwood monitor riser with concealed aluminum accessory tray.",
        fullDescription:
          "Elevate your workspace ergonomics and declutter your desktop. Hand-finished solid hardwood paired with a powder-coated steel substructure supports dual monitors up to 45 kg while tucking keyboards, notebooks, and hubs neatly beneath.",
        categoryId: catMap["workspace-desk"],
        brandId: brandMap["crate-studio"],
        sku: "CRT-DESK-001",
        productType: "VARIANT",
        basePriceCents: 18900,
        salePriceCents: 15900,
        currency: "USD",
        featured: true,
        publicationStatus: "PUBLISHED",
        specificationsJson: JSON.stringify({
          "Load Capacity": "45 kg",
          "Height": "11.4 cm",
          "Finish": "Low-VOC matte oil",
          "Warranty": "5 years",
        }),
        seoTitle: "Modular Hardwood Desk Shelf | CRaTe",
        seoDescription: "Solid walnut and oak monitor stand with integrated steel tray.",
        images: {
          create: [
            {
              url: "https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=1200&q=80",
              altText: "Modular Hardwood Desk Shelf on minimalist desk",
              isPrimary: true,
              sortOrder: 0,
            },
            {
              url: "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=1200&q=80",
              altText: "Side angle of desk workspace",
              isPrimary: false,
              sortOrder: 1,
            },
          ],
        },
      },
    });

    const variants = [
      { sku: "CRT-DESK-001-WAL-STD", title: "American Walnut / Standard", basePriceCents: 18900, salePriceCents: 15900, vals: [walnutVal.id, stdSizeVal.id], stock: 18, cost: 7200 },
      { sku: "CRT-DESK-001-WAL-LRG", title: "American Walnut / Large", basePriceCents: 22900, salePriceCents: 19900, vals: [walnutVal.id, lgSizeVal.id], stock: 7, cost: 8900 },
      { sku: "CRT-DESK-001-OAK-STD", title: "White Oak / Standard", basePriceCents: 18900, salePriceCents: 15900, vals: [oakVal.id, stdSizeVal.id], stock: 3, cost: 7000 },
    ];

    for (const v of variants) {
      const variant = await prisma.productVariant.create({
        data: {
          productId: deskShelf.id,
          sku: v.sku,
          title: v.title,
          basePriceCents: v.basePriceCents,
          salePriceCents: v.salePriceCents,
          attributes: {
            create: v.vals.map((attributeValueId) => ({ attributeValueId })),
          },
        },
      });
      const inv = await prisma.inventoryItem.create({
        data: {
          productId: deskShelf.id,
          variantId: variant.id,
          locationId: mainLocation.id,
          stockQty: v.stock,
          lowStockThreshold: 5,
          unitCostCents: v.cost,
        },
      });
      await prisma.inventoryMovement.create({
        data: {
          inventoryItemId: inv.id,
          movementType: "RECEIVE",
          previousQty: 0,
          adjustmentQty: v.stock,
          resultingQty: v.stock,
          reason: "Initial stock seed",
          actorType: "ADMIN",
          actorId: admin.id,
        },
      });
    }
  }

  // Product 2: Variant product (Weatherproof Transit Pack)
  let transitPack = await prisma.product.findUnique({ where: { slug: "transit-daypack-24l" } });
  if (!transitPack) {
    transitPack = await prisma.product.create({
      data: {
        name: "Transit 24L Weatherproof Daypack",
        slug: "transit-daypack-24l",
        shortDescription: "Ballistic nylon commuter pack with suspended 16-inch laptop vault.",
        fullDescription:
          "Built for daily commutes and weekend flights alike. Constructed from 840D recycled ballistic nylon with YKK AquaGuard zippers, a clamshell main compartment, and contoured high-density shoulder harnesses.",
        categoryId: catMap["carry-travel"],
        brandId: brandMap["fieldwork-co"],
        sku: "FW-PACK-24",
        productType: "VARIANT",
        basePriceCents: 21500,
        currency: "USD",
        featured: true,
        publicationStatus: "PUBLISHED",
        specificationsJson: JSON.stringify({
          "Capacity": "24 Litres",
          "Laptop Sleeve": "Up to 16 inch",
          "Shell": "840D Recycled Ballistic Nylon",
          "Weight": "1.18 kg",
        }),
        images: {
          create: [
            {
              url: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=80",
              altText: "Transit 24L Weatherproof Daypack",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });

    const packVariants = [
      { sku: "FW-PACK-24-BLK", title: "Matte Black", vals: [blackVal.id], stock: 24, cost: 8200 },
      { sku: "FW-PACK-24-OLV", title: "Field Olive", vals: [oliveVal.id], stock: 11, cost: 8200 },
      { sku: "FW-PACK-24-SND", title: "Warm Sand", vals: [sandVal.id], stock: 0, cost: 8200 },
    ];

    for (const v of packVariants) {
      const variant = await prisma.productVariant.create({
        data: {
          productId: transitPack.id,
          sku: v.sku,
          title: v.title,
          basePriceCents: 21500,
          attributes: {
            create: v.vals.map((attributeValueId) => ({ attributeValueId })),
          },
        },
      });
      const inv = await prisma.inventoryItem.create({
        data: {
          productId: transitPack.id,
          variantId: variant.id,
          locationId: mainLocation.id,
          stockQty: v.stock,
          lowStockThreshold: 5,
          unitCostCents: v.cost,
        },
      });
      if (v.stock > 0) {
        await prisma.inventoryMovement.create({
          data: {
            inventoryItemId: inv.id,
            movementType: "RECEIVE",
            previousQty: 0,
            adjustmentQty: v.stock,
            resultingQty: v.stock,
            reason: "Initial stock seed",
            actorType: "ADMIN",
            actorId: admin.id,
          },
        });
      }
    }
  }

  // Product 3: Simple Product (Acoustic Desk Speaker)
  let speaker = await prisma.product.findUnique({ where: { slug: "monolith-wireless-speaker" } });
  if (!speaker) {
    speaker = await prisma.product.create({
      data: {
        name: "Monolith Anodized Desk Speaker",
        slug: "monolith-wireless-speaker",
        shortDescription: "Machined aluminum Hi-Fi wireless speaker with USB-C DAC input.",
        fullDescription:
          "Precision-tuned acoustic chamber milled from a single block of anodized aluminum. Delivers balanced studio clarity via Bluetooth 5.3 or lossless USB-C audio.",
        categoryId: catMap["audio-tech"],
        brandId: brandMap["nordic-form"],
        sku: "NF-SPK-01",
        productType: "SIMPLE",
        basePriceCents: 29900,
        salePriceCents: 24900,
        currency: "USD",
        featured: true,
        publicationStatus: "PUBLISHED",
        specificationsJson: JSON.stringify({
          "Output": "40W RMS Class-D",
          "Inputs": "Bluetooth 5.3, USB-C DAC, 3.5mm Aux",
          "Battery": "18 hours continuous",
          "Enclosure": "Bead-blasted 6061 Aluminum",
        }),
        images: {
          create: [
            {
              url: "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=1200&q=80",
              altText: "Monolith Anodized Desk Speaker",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });
    const inv = await prisma.inventoryItem.create({
      data: {
        productId: speaker.id,
        variantId: null,
        locationId: mainLocation.id,
        stockQty: 14,
        lowStockThreshold: 4,
        unitCostCents: 11500,
      },
    });
    await prisma.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: "RECEIVE",
        previousQty: 0,
        adjustmentQty: 14,
        resultingQty: 14,
        reason: "Initial stock seed",
        actorType: "ADMIN",
        actorId: admin.id,
      },
    });
  }

  // Product 4: Simple Product (Pour-Over Ceramic Kettle)
  let kettle = await prisma.product.findUnique({ where: { slug: "stoneware-pour-over-set" } });
  if (!kettle) {
    kettle = await prisma.product.create({
      data: {
        name: "Kiln Stoneware Pour-Over Set",
        slug: "stoneware-pour-over-set",
        shortDescription: "Hand-glazed ribbed ceramic dripper and 600ml thermal carafe.",
        fullDescription:
          "Wheel-thrown stoneware engineered for optimal thermal stability during extraction. Dishwasher safe and finished in a tactile mineral matte glaze.",
        categoryId: catMap["home-living"],
        brandId: brandMap["nordic-form"],
        sku: "NF-HOME-04",
        productType: "SIMPLE",
        basePriceCents: 7800,
        currency: "USD",
        featured: true,
        publicationStatus: "PUBLISHED",
        specificationsJson: JSON.stringify({
          "Capacity": "600 ml",
          "Filter Size": "02 Cone",
          "Material": "High-fire Stoneware",
          "Care": "Dishwasher safe",
        }),
        images: {
          create: [
            {
              url: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1200&q=80",
              altText: "Kiln Stoneware Pour-Over Set",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });
    const inv = await prisma.inventoryItem.create({
      data: {
        productId: kettle.id,
        variantId: null,
        locationId: mainLocation.id,
        stockQty: 30,
        lowStockThreshold: 8,
        unitCostCents: 2600,
      },
    });
    await prisma.inventoryMovement.create({
      data: {
        inventoryItemId: inv.id,
        movementType: "RECEIVE",
        previousQty: 0,
        adjustmentQty: 30,
        resultingQty: 30,
        reason: "Initial stock seed",
        actorType: "ADMIN",
        actorId: admin.id,
      },
    });
  }

  // Product 5: Preorder item (0 stock, preorderEnabled = true)
  let lamp = await prisma.product.findUnique({ where: { slug: "arc-architectural-lamp" } });
  if (!lamp) {
    lamp = await prisma.product.create({
      data: {
        name: "Arc Architectural Task Lamp",
        slug: "arc-architectural-lamp",
        shortDescription: "CRI 97+ stepless dimming LED desk lamp with weighted brass base.",
        fullDescription:
          "Precision-balanced aluminum arm with tactile rotary dimmer and memory temperature presets (2700K–5000K). Next production batch ships in 14 days.",
        categoryId: catMap["workspace-desk"],
        brandId: brandMap["crate-studio"],
        sku: "CRT-LAMP-02",
        productType: "SIMPLE",
        basePriceCents: 16500,
        currency: "USD",
        featured: false,
        publicationStatus: "PUBLISHED",
        preorderEnabled: true,
        specificationsJson: JSON.stringify({
          "CRI": "97+",
          "Color Temp": "2700K – 5000K",
          "Base": "Solid Machined Brass",
        }),
        images: {
          create: [
            {
              url: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1200&q=80",
              altText: "Arc Architectural Task Lamp",
              isPrimary: true,
              sortOrder: 0,
            },
          ],
        },
      },
    });
    await prisma.inventoryItem.create({
      data: {
        productId: lamp.id,
        variantId: null,
        locationId: mainLocation.id,
        stockQty: 0,
        lowStockThreshold: 3,
        unitCostCents: 6500,
      },
    });
  }

  // 8. Promotions & Discount Codes
  const launchPromo = await prisma.promotion.findFirst({
    where: { name: "Welcome Launch Offer" },
  });
  if (!launchPromo) {
    const promo = await prisma.promotion.create({
      data: {
        name: "Welcome Launch Offer",
        description: "10% off orders over $50.",
        isActive: true,
      },
    });
    await prisma.discountCode.upsert({
      where: { code: "WELCOME10" },
      create: {
        promotionId: promo.id,
        code: "WELCOME10",
        discountType: "PERCENTAGE",
        value: 10,
        minOrderCents: 5000,
        isActive: true,
      },
      update: {},
    });
    await prisma.discountCode.upsert({
      where: { code: "FREESHIP" },
      create: {
        promotionId: promo.id,
        code: "FREESHIP",
        discountType: "FREE_DELIVERY",
        value: 0,
        minOrderCents: 2500,
        isActive: true,
      },
      update: {},
    });
  }

  console.log("CRaTe seed complete!");
  console.log("  Admin login:    admin@crate.shop / Admin123!");
  console.log("  Customer login: alex@example.com / Customer123!");

  // 9. Idempotent Mini-Importation Demo Data (Listings, Supplier, Batch)
  const sampleListing = await prisma.importListing.findUnique({
    where: { slug: "anker-powerbank-20000mah-import" },
  });
  if (!sampleListing) {
    await prisma.importListing.create({
      data: {
        title: "Anker 20,000mAh Fast-Charge Power Bank",
        slug: "anker-powerbank-20000mah-import",
        description:
          "Consolidated air-freight import from China to Accra. 65W USB-C PD output suitable for laptops and phones. Request to receive a formal GH₵ quotation.",
        status: "PUBLISHED",
        indicativePriceCents: 68000, // GH₵680.00
        currency: "GHS",
        minimumQuantity: 1,
        depositType: "PERCENTAGE",
        depositValue: 50,
        originCountry: "CN",
        requestDeadline: new Date(Date.now() + 14 * 86400000),
        estimatedArrivalStart: new Date(Date.now() + 25 * 86400000),
        estimatedArrivalEnd: new Date(Date.now() + 35 * 86400000),
        imagesJson: JSON.stringify([
          "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=900&q=80",
        ]),
        createdById: admin.id,
      },
    });
  }

  await prisma.supplier.upsert({
    where: { supplierCode: "SUP-GZ-001" },
    create: {
      name: "Guangzhou Apex Electronics Ltd.",
      supplierCode: "SUP-GZ-001",
      country: "CN",
      contactName: "Chen Wei",
      defaultCurrency: "USD",
      paymentTerms: "50% deposit before dispatch",
    },
    update: {},
  });

  await prisma.importBatch.upsert({
    where: { batchNumber: "BCH-ACC-2026-001" },
    create: {
      batchNumber: "BCH-ACC-2026-001",
      name: "Accra Air Cargo Consolidation #1",
      status: "OPEN_FOR_REQUESTS",
      originCountry: "CN",
      destinationCountry: "GH",
      createdById: admin.id,
      notes: "Open consolidation batch for small electronics and desk accessories.",
    },
    update: {},
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
