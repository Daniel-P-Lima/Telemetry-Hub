import { Module } from '@nestjs/common';
import { LiveController } from './live.controller.js';
import { ReadingsListener } from './readings-listener.js';

@Module({
  controllers: [LiveController],
  providers: [ReadingsListener],
})
export class LiveModule {}
