import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { config } from './core/config';

async function main() {
  const app = configureApp(await NestFactory.create(AppModule));
  await app.listen(config().PORT);
}
void main();
