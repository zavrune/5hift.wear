import "dotenv/config";
import { runSeed } from "./seed";

async function main() {
  try {
    await runSeed();
    console.log("Database seeded successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  }
}

main();
