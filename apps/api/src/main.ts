import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { prepareDemo } from './cli/demo-content';
import { config } from './core/config';

async function main() {
  const app = configureApp(await NestFactory.create(AppModule));
  await prepareDemo(app);
  await app.listen(config().PORT);
}
void main();
