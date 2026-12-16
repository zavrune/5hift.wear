import { eq } from "drizzle-orm";
import { products } from "@/db/schema";

export function getProductStatusCondition(includeAll: boolean, requestedStatus: string | null) {
  if (!includeAll) return eq(products.status, "active");
  return requestedStatus ? eq(products.status, requestedStatus) : undefined;
}
