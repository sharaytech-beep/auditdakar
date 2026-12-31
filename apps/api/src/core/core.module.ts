import { Global, Module } from '@nestjs/common';
import { Db } from './db';
import { Jobs } from './jobs';
import { Mailer } from './mail';
import { Storage } from './storage';

@Global()
@Module({ providers: [Db, Jobs, Mailer, Storage], exports: [Db, Jobs, Mailer, Storage] })
export class CoreModule {}
