const path = require("path");
const dotenv = require(
  path.resolve(__dirname, "../services/product-service/node_modules/dotenv")
);

dotenv.config({
  path: path.resolve(__dirname, "../services/product-service/.env"),
});

const mongoose = require(
  path.resolve(__dirname, "../services/product-service/node_modules/mongoose")
);
const Product = require(
  path.resolve(__dirname, "../services/product-service/src/models/product.model")
);

const JEWELLERY_CATALOG = [
  // A. Necklaces (6)
  {
    pname: "Aurelia Hammered Disc Pendant",
    type: "Necklaces",
    brand: "Lunara",
    price: 145,
    stock: 24,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/aurelia-pendant-necklace.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Pendant", "Bestseller"],
    description:
      "A hand-finished 18k gold vermeil disc pendant suspended on a whisper-fine 45 cm cable chain. Subtle hammered facets catch soft afternoon light for effortless daily wear.",
  },
  {
    pname: "Solstice Molten Collar Necklace",
    type: "Necklaces",
    brand: "Lunara",
    price: 380,
    stock: 10,
    lowStockThreshold: 3,
    discount: 0,
    imageUrl: "/images/products/solstice-sculptural-necklace.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Collar", "Bestseller"],
    description:
      "Fluid, gallery-inspired curves cast in recycled sterling silver with thick 18k gold vermeil plating. Designed to sit gracefully along the collarbone.",
  },
  {
    pname: "Lumière Baroque Pearl Pendant",
    type: "Necklaces",
    brand: "Lunara",
    price: 195,
    stock: 18,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/lumiere-pearl-pendant.jpg",
    tags: ["The Pearl Collection", "Freshwater Pearl", "18k Gold Vermeil", "Bestseller"],
    description:
      "A single organically shaped cultured freshwater pearl cradled in a minimal gold bail on a delicate 46 cm box chain. Each pearl carries its own iridescent silhouette.",
  },
  {
    pname: "Vesper Layered Herringbone Chain",
    type: "Necklaces",
    brand: "Lunara",
    price: 225,
    stock: 16,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/vesper-layered-chain.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Layered", "New Arrival"],
    description:
      "Two complementary 18k gold vermeil chains—a liquid herringbone ribbon and a fine box link—paired on a single clasp for instant layered poise.",
  },
  {
    pname: "Coeur Sculpted Locket Necklace",
    type: "Necklaces",
    brand: "Lunara",
    price: 165,
    stock: 20,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/coeur-delicate-necklace.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "Keepsake"],
    description:
      "A softly contoured, pocket-smooth heart locket suspended from an adjustable 42–46 cm chain. Crafted in brushed 18k gold vermeil over sterling silver.",
  },
  {
    pname: "Linea Architectural Bar Necklace",
    type: "Necklaces",
    brand: "Lunara",
    price: 175,
    stock: 22,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/linea-geometric-necklace.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Minimalist", "New Arrival"],
    description:
      "Clean geometry distilled into a slim, mirror-polished horizontal bar on a fine gold vermeil chain. Designed for solo wear or crisp layering.",
  },

  // B. Earrings (7)
  {
    pname: "Atelier Classic Gold Hoops",
    type: "Earrings",
    brand: "Lunara",
    price: 135,
    stock: 30,
    lowStockThreshold: 6,
    discount: 0,
    imageUrl: "/images/products/atelier-classic-hoops.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Hoops", "Bestseller"],
    description:
      "Hollow-core 22 mm hoops crafted in 18k gold vermeil for weightless comfort from morning coffee through evening.",
  },
  {
    pname: "Maris Sculptural Wave Hoops",
    type: "Earrings",
    brand: "Lunara",
    price: 210,
    stock: 14,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/maris-sculptural-hoops.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Hoops", "New Arrival"],
    description:
      "Organic, undulating gold forms that wrap softly around the earlobe with a secure custom post-and-clutch closure.",
  },
  {
    pname: "Nacre Freshwater Pearl Drops",
    type: "Earrings",
    brand: "Lunara",
    price: 185,
    stock: 19,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/nacre-pearl-drops.jpg",
    tags: ["The Pearl Collection", "Freshwater Pearl", "18k Gold Vermeil", "Bestseller"],
    description:
      "Matched cultured freshwater pearls suspended from slender 18k gold vermeil huggies, moving gently with every turn.",
  },
  {
    pname: "Étoile Minimal Dome Studs",
    type: "Earrings",
    brand: "Lunara",
    price: 95,
    stock: 35,
    lowStockThreshold: 8,
    discount: 0,
    imageUrl: "/images/products/etoile-minimal-studs.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "Studs"],
    description:
      "Petite satin-finished gold dome studs designed for everyday stacking or quiet single-piercing elegance.",
  },
  {
    pname: "Flora Sculpted Petal Earrings",
    type: "Earrings",
    brand: "Lunara",
    price: 190,
    stock: 15,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/flora-petal-earrings.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Floral", "New Arrival"],
    description:
      "Delicately cupped botanical petals in warm brushed 18k gold vermeil that frame the face with soft sculptural shadow.",
  },
  {
    pname: "Arc Contemporary Ear Cuff",
    type: "Earrings",
    brand: "Lunara",
    price: 85,
    stock: 28,
    lowStockThreshold: 6,
    discount: 0,
    imageUrl: "/images/products/arc-ear-cuff.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Ear Cuff"],
    description:
      "A sleek, no-piercing twin-band ear cuff in polished 18k gold vermeil that hugs the mid-ear effortlessly.",
  },
  {
    pname: "Sovereign Filigree Drop Earrings",
    type: "Earrings",
    brand: "Lunara",
    price: 340,
    stock: 8,
    lowStockThreshold: 3,
    discount: 0,
    imageUrl: "/images/products/sovereign-filigree-drops.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Heritage", "Limited Edition"],
    description:
      "Architectural open-work drops inspired by classic atelier metalwork, finished in high-karat gold vermeil.",
  },

  // C. Rings (7)
  {
    pname: "Fil Fine Stacking Band",
    type: "Rings",
    brand: "Lunara",
    price: 75,
    stock: 40,
    lowStockThreshold: 8,
    discount: 0,
    imageUrl: "/images/products/fil-stacking-ring.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Stacking Ring"],
    description:
      "A 1.5 mm knife-edge band in 18k gold vermeil over sterling silver—light enough to stack in threes or wear as a whisper-thin solo band.",
  },
  {
    pname: "Dune Molten Dome Ring",
    type: "Rings",
    brand: "Lunara",
    price: 160,
    stock: 18,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/dune-sculptural-ring.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Dome Ring", "Bestseller"],
    description:
      "A tactile, softly asymmetric dome ring with a hollow comfort-fit interior and mirror-polished gold finish.",
  },
  {
    pname: "Perle Nestled Pearl Ring",
    type: "Rings",
    brand: "Lunara",
    price: 155,
    stock: 20,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/perle-accent-ring.jpg",
    tags: ["The Pearl Collection", "Freshwater Pearl", "18k Gold Vermeil"],
    description:
      "A petite cultured freshwater pearl nestled inside a sculpted gold bezel atop a slender rounded band.",
  },
  {
    pname: "Torsade Twisted Rope Ring",
    type: "Rings",
    brand: "Lunara",
    price: 120,
    stock: 25,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/torsade-twisted-band.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "Textured"],
    description:
      "Two fine gold vermeil strands braided together for subtle texture and gentle light play across the hand.",
  },
  {
    pname: "Céleste Bezel Solitaire Ring",
    type: "Rings",
    brand: "Lunara",
    price: 265,
    stock: 12,
    lowStockThreshold: 3,
    discount: 0,
    imageUrl: "/images/products/celeste-solitaire-ring.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "White Topaz", "New Arrival"],
    description:
      "An oval-cut natural white topaz set in a low-profile brushed 18k gold vermeil bezel for understated sparkle.",
  },
  {
    pname: "Aura Contemporary Open Ring",
    type: "Rings",
    brand: "Lunara",
    price: 140,
    stock: 22,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/aura-open-ring.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Open Ring"],
    description:
      "A sculptural open-shank band ending in two tapered gold droplets that float gracefully across the finger.",
  },
  {
    pname: "Maison Oval Signet Ring",
    type: "Rings",
    brand: "Lunara",
    price: 185,
    stock: 16,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/maison-oval-signet.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Signet"],
    description:
      "A modern heirloom silhouette with a satin-brushed oval face and softly chamfered edges in 18k gold vermeil.",
  },

  // D. Bracelets and Bangles (6)
  {
    pname: "Chaîne Fine Link Bracelet",
    type: "Bracelets",
    brand: "Lunara",
    price: 115,
    stock: 26,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/chaine-minimal-bracelet.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Chain Bracelet"],
    description:
      "Delicate elongated paperclip links in 18k gold vermeil with an adjustable lobster clasp for a tailored wrist drape.",
  },
  {
    pname: "Soleil Hinged Gold Bangle",
    type: "Bracelets",
    brand: "Lunara",
    price: 240,
    stock: 14,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/soleil-classic-bangle.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "Bangle", "Bestseller"],
    description:
      "An oval-profile hinged bangle engineered for a seamless silhouette and effortless one-handed fastening.",
  },
  {
    pname: "Perle Freshwater Strand Bracelet",
    type: "Bracelets",
    brand: "Lunara",
    price: 175,
    stock: 18,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/perle-strand-bracelet.jpg",
    tags: ["The Pearl Collection", "Freshwater Pearl", "18k Gold Vermeil"],
    description:
      "Hand-knotted petite freshwater pearls paired with a signature 18k gold vermeil T-bar toggle clasp.",
  },
  {
    pname: "Onda Sculptural Wrist Cuff",
    type: "Bracelets",
    brand: "Lunara",
    price: 295,
    stock: 10,
    lowStockThreshold: 3,
    discount: 0,
    imageUrl: "/images/products/onda-sculptural-cuff.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Cuff"],
    description:
      "A fluid, wide open cuff shaped by hand-carved wax moulds and finished in luminous 18k gold vermeil.",
  },
  {
    pname: "Luna Crescent Charm Bracelet",
    type: "Bracelets",
    brand: "Lunara",
    price: 150,
    stock: 20,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/luna-charm-bracelet.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Celestial", "New Arrival"],
    description:
      "A fine 18k gold vermeil trace chain accented with a slender crescent moon and a tiny bezel-set white topaz.",
  },
  {
    pname: "Duo Twin-Chain Bracelet",
    type: "Bracelets",
    brand: "Lunara",
    price: 160,
    stock: 21,
    lowStockThreshold: 5,
    discount: 0,
    imageUrl: "/images/products/duo-layered-bracelet.jpg",
    tags: ["The Everyday Edit", "18k Gold Vermeil", "Layered"],
    description:
      "Two fine gold vermeil chains—one curb, one bead-station—joined at the clasp for effortless wrist layering.",
  },

  // E. Premium Collections & Limited Editions (6)
  {
    pname: "Nocturne Signature Collar Necklace",
    type: "Necklaces",
    brand: "Lunara",
    price: 460,
    stock: 6,
    lowStockThreshold: 2,
    discount: 0,
    imageUrl: "/images/products/nocturne-signature-collar.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Limited Edition", "Signature"],
    description:
      "Our signature gallery collar: articulated satin-gold links that contour naturally to the neckline in a small-batch numbered edition.",
  },
  {
    pname: "Astrid North Star Medallion",
    type: "Necklaces",
    brand: "Lunara",
    price: 235,
    stock: 15,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/astrid-celestial-pendant.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Celestial", "New Arrival"],
    description:
      "An engraved eight-point star medallion centered with a flush-set white topaz on a 50 cm gold vermeil rope chain.",
  },
  {
    pname: "Séléné Graduated Pearl Choker",
    type: "Necklaces",
    brand: "Lunara",
    price: 390,
    stock: 7,
    lowStockThreshold: 2,
    discount: 0,
    imageUrl: "/images/products/selene-pearl-choker.jpg",
    tags: ["The Pearl Collection", "Freshwater Pearl", "18k Gold Vermeil", "Limited Edition"],
    description:
      "Lustrous graduated freshwater pearls individually knotted on silk cord and finished with an architectural gold box clasp.",
  },
  {
    pname: "Orbit Celestial Drop Hoops",
    type: "Earrings",
    brand: "Lunara",
    price: 220,
    stock: 14,
    lowStockThreshold: 3,
    discount: 0,
    imageUrl: "/images/products/orbit-celestial-hoops.jpg",
    tags: ["Golden Hour", "18k Gold Vermeil", "Celestial"],
    description:
      "Fine gold vermeil hoops cradling detachable planetary pearl and white-topaz drops for day-to-evening versatility.",
  },
  {
    pname: "L'Essentiel Vermeil Stud & Chain Duo",
    type: "Earrings",
    brand: "Lunara",
    price: 250,
    stock: 16,
    lowStockThreshold: 4,
    discount: 0,
    imageUrl: "/images/products/lessentiel-gift-duo.jpg",
    tags: ["Timeless Essentials", "18k Gold Vermeil", "Bestseller", "Gift Set"],
    description:
      "Presented in a linen-lined keepsake box: our classic dome studs paired with a matching fine gold pendant.",
  },
  {
    pname: "Orion Hammered Limited Cuff",
    type: "Bracelets",
    brand: "Lunara",
    price: 420,
    stock: 5,
    lowStockThreshold: 2,
    discount: 0,
    imageUrl: "/images/products/orion-limited-cuff.jpg",
    tags: ["Sculptural Statements", "18k Gold Vermeil", "Limited Edition"],
    description:
      "Hand-textured architectural cuff in heavy-gauge sterling silver with 2.5-micron 18k gold vermeil plating.",
  },
];

async function seed() {
  const isProd = process.env.NODE_ENV === "production";
  const forceProd = process.argv.includes("--force-prod");
  if (isProd && !forceProd) {
    console.error("Refusing to seed when NODE_ENV=production without --force-prod.");
    process.exit(1);
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("MONGO_URI is not configured in services/product-service/.env");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log("Connected to Product Service MongoDB for jewellery catalogue seeding.");

  let created = 0;
  let updated = 0;
  let preservedInventory = 0;

  for (const item of JEWELLERY_CATALOG) {
    const existing = await Product.findOne({
      pname: item.pname,
      brand: item.brand,
    });

    if (!existing) {
      await Product.create({
        ...item,
        reservedStock: 0,
        soldStock: 0,
      });
      created += 1;
      continue;
    }

    const hasPurchaseHistory =
      (existing.soldStock || 0) > 0 || (existing.reservedStock || 0) > 0;

    if (hasPurchaseHistory) {
      // Preserve live inventory and pricing when customers have already reserved/purchased
      existing.type = item.type;
      existing.description = item.description;
      existing.tags = item.tags;
      existing.imageUrl = item.imageUrl;
      await existing.save();
      preservedInventory += 1;
    } else {
      existing.type = item.type;
      existing.description = item.description;
      existing.tags = item.tags;
      existing.imageUrl = item.imageUrl;
      existing.price = item.price;
      existing.stock = item.stock;
      existing.lowStockThreshold = item.lowStockThreshold;
      existing.discount = item.discount;
      await existing.save();
      updated += 1;
    }
  }

  const totalLunara = await Product.countDocuments({ brand: "Lunara" });
  console.log(
    `Jewellery seed complete -> Created: ${created}, Updated: ${updated}, Preserved (with order history): ${preservedInventory}, Total Lunara products: ${totalLunara}`
  );

  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("Jewellery seed failed:", err.message);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  process.exit(1);
});
