import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { errorSchema } from "@life-pulse/shared";

const require = createRequire(import.meta.url);

/**
 * Vercel uploads only the files that the code names. NestJS looks for the styles and scripts of this page while it
 * runs, so without these lines the live page would be empty.
 */
const pageFiles = [
  require.resolve("swagger-ui-dist/swagger-ui.css"),
  require.resolve("swagger-ui-dist/swagger-ui-bundle.js"),
  require.resolve("swagger-ui-dist/swagger-ui-standalone-preset.js"),
  require.resolve("swagger-ui-dist/favicon-16x16.png"),
  require.resolve("swagger-ui-dist/favicon-32x32.png"),
] as const;

/** Puts the reference of the API at `/api/docs`, made from the routes that really exist. */
export function setUpApiDocs(app: INestApplication): void {
  const description = new DocumentBuilder()
    .setTitle("Life Pulse API")
    .setVersion("0.1.0")
    .addGlobalResponse({ status: "default", description: "Any error", standardSchema: errorSchema })
    .build();

  SwaggerModule.setup("api/docs", app, () => SwaggerModule.createDocument(app, description), {
    customSiteTitle: "Life Pulse API",
    customSwaggerUiPath: dirname(pageFiles[0]),
    // "Try it out" is a part of our own site, so it says so like the web app. This function runs in the browser.
    swaggerOptions: {
      requestInterceptor: (request: { headers: Record<string, string> }) => {
        request.headers["X-Life-Pulse"] = "1";
        return request;
      },
    },
  });
}
