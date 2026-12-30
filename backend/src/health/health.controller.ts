import { Controller, Get, Header } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { healthSchema, type Health } from "@life-pulse/shared";
import { HealthService } from "./health.service.ts";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  // An old answer from a cache would hide that the API is down.
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ description: "The API and its database are running", standardSchema: healthSchema })
  check(): Promise<Health> {
    return this.health.check();
  }
}
