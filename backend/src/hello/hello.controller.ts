import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { helloSchema, type Hello } from "@life-pulse/shared";
import { HelloService } from "./hello.service.ts";

@ApiTags("Hello")
@Controller("hello")
export class HelloController {
  constructor(private readonly hello: HelloService) {}

  @Get()
  @ApiOkResponse({ description: "A greeting", standardSchema: helloSchema })
  greet(): Hello {
    return this.hello.greet();
  }
}
