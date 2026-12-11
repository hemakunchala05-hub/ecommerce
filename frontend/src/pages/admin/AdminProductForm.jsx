import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { createProduct, getProduct, updateProduct } from "../../api/products";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import Spinner from "../../components/common/Spinner";

const schema = z.object({
  pname: z.string().min(2),
  type: z.string().min(1),
  brand: z.string().min(1),
  description: z.string().min(8),
  price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0),
  discount: z.coerce.number().min(0).max(100).optional(),
  imageUrl: z.string().optional(),
  tags: z.string().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
});

export default function AdminProductForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(isEdit);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!isEdit) return undefined;
    getProduct(id)
      .then((res) => {
        const p = res.data;
        reset({
          pname: p.pname,
          type: p.type,
          brand: p.brand,
          description: p.description,
          price: p.price,
          stock: p.stock,
          discount: p.discount ?? 0,
          imageUrl: p.imageUrl || "",
          tags: (p.tags || []).join(", "),
          lowStockThreshold: p.lowStockThreshold ?? 5,
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [id, isEdit, reset]);

  if (loading) return <Spinner />;

  const onSubmit = async (values) => {
    const payload = {
      ...values,
      tags: values.tags
        ? values.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      imageUrl: values.imageUrl || undefined,
    };
    try {
      if (isEdit) await updateProduct(id, payload);
      else await createProduct(payload);
      toast.success(isEdit ? "Product updated" : "Product created");
      navigate("/admin/products");
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-4xl">{isEdit ? "Edit product" : "New product"}</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
        <Field label="Name" error={errors.pname?.message} {...register("pname")} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Type" error={errors.type?.message} {...register("type")} />
          <Field label="Brand" error={errors.brand?.message} {...register("brand")} />
        </div>
        <Field label="Description" as="textarea" rows={4} error={errors.description?.message} {...register("description")} />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Price" type="number" step="0.01" error={errors.price?.message} {...register("price")} />
          <Field label="Stock" type="number" error={errors.stock?.message} {...register("stock")} />
          <Field label="Discount %" type="number" error={errors.discount?.message} {...register("discount")} />
        </div>
        <Field label="Low stock threshold" type="number" {...register("lowStockThreshold")} />
        <Field label="Image URL" hint="Optional. The catalog stores a URL only." {...register("imageUrl")} />
        <Field label="Tags" hint="Comma-separated" {...register("tags")} />
        <Button type="submit" loading={isSubmitting}>
          Save
        </Button>
      </form>
    </div>
  );
}
