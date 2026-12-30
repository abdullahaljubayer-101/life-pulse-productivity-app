import { Injectable } from "@nestjs/common";
import type { Health } from "@life-pulse/shared";

@Injectable()
export class HealthService {
  check(): Health {
    return { status: "ok", uptimeSeconds: Math.round(process.uptime() * 10) / 10 };
  }
}
