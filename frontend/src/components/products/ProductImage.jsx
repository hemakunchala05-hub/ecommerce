import { useState } from "react";
import { getFallbackStyle, getProductImage, getProductName } from "../../utils/product";
import { cn } from "../../utils/format";

export default function ProductImage({ product, className, zoom }) {
  const src = getProductImage(product);
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed;

  return (
    <div className={cn("relative overflow-hidden bg-cream", className)}>
      {showImage ? (
        <img
          src={src}
          alt={getProductName(product)}
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full object-cover transition-transform duration-700",
            zoom && "group-hover:scale-105"
          )}
        />
      ) : (
        <div
          className="flex h-full min-h-[16rem] w-full items-end p-5"
          style={{ background: getFallbackStyle(product) }}
        >
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-charcoal/70">
              {product?.type || "Collection"}
            </p>
            <p className="font-serif text-2xl text-charcoal">{getProductName(product)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
