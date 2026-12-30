import { Injectable } from "@nestjs/common";
import type { Hello } from "@life-pulse/shared";

@Injectable()
export class HelloService {
  greet(): Hello {
    return { message: "Hello from the Life Pulse API" };
  }
}
