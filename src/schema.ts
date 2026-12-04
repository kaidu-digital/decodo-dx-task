import { z } from "zod";

/**
 * Stock state of a product, normalised across providers.
 * The shop shows "Turime" (in stock) and "Neturime" (out of stock).
 */
export const AvailabilitySchema = z.enum(["in_stock", "out_of_stock", "backorder"]);
export type Availability = z.infer<typeof AvailabilitySchema>;

/** One product, as every provider runner must return it. */
export const ProductSchema = z.object({
  /** Product name as shown on the page, HTML entities decoded. */
  title: z.string().trim().min(1),
  /**
   * Current price in major units (e.g. 589.99), sale price if on sale.
   * Variable products: the lowest price ("from" price).
   * null when the page shows no price.
   */
  price: z.number().nonnegative().nullable(),
  /** ISO 4217 code, e.g. "EUR". null when there is no price. */
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "ISO 4217 code, 3 upper-case letters")
    .nullable(),
  /** null when the provider did not return the field. */
  availability: AvailabilitySchema.nullable(),
  /** Absolute URL of the product page. */
  url: z.url(),
});
export type Product = z.infer<typeof ProductSchema>;

/** Wrapper for providers that extract many products from one page. */
export const ProductListSchema = z.object({
  products: z.array(ProductSchema),
});
export type ProductList = z.infer<typeof ProductListSchema>;

/** JSON Schema forms, for providers that take a schema for LLM extraction. */
export const productJsonSchema = z.toJSONSchema(ProductSchema);
export const productListJsonSchema = z.toJSONSchema(ProductListSchema);
