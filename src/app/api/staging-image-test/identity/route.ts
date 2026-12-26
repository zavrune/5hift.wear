import { NextResponse } from "next/server";
import { databaseConnection, pool } from "@/db";
import { createStagingDatabaseFingerprint } from "@/lib/staging-database-identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getAllowedStagingDeployment() {
  if (process.env.STAGING_IMAGE_TEST_ENABLED !== "1") return null;
  if (process.env.VERCEL_ENV?.toLowerCase() === "production") return null;

  const deploymentEnvironment = (
    process.env.VERCEL_ENV || process.env.STAGING_DEPLOYMENT_ENVIRONMENT || ""
  ).trim().toLowerCase();
  if (!["preview", "staging"].includes(deploymentEnvironment)) return null;

  const environmentId = process.env.STAGING_ENVIRONMENT_ID?.trim();
  if (!environmentId || environmentId.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(environmentId)) {
    return null;
  }

  return { deploymentEnvironment, environmentId };
}

export async function GET() {
  const stagingDeployment = getAllowedStagingDeployment();
  if (!stagingDeployment) return new NextResponse(null, { status: 404 });

  try {
    // This is the exact validated configuration used to construct the app Pool;
    // do not reinterpret DATABASE_URL or the host, port, database, role, or TLS settings.
    const result = await pool.query<{ database_name: string; database_user: string }>(
      "SELECT current_database() AS database_name, current_user AS database_user",
    );
    const database = result.rows[0];
    if (!database) return new NextResponse(null, { status: 503 });

    const databaseFingerprint = createStagingDatabaseFingerprint(
      databaseConnection,
      database.database_name,
      database.database_user,
    );

    return NextResponse.json(
      {
        ...stagingDeployment,
        databaseFingerprint,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    // Avoid logging driver errors that could contain infrastructure details.
    console.error("Staging image-test identity probe failed.");
    return new NextResponse(null, { status: 503 });
  }
}
