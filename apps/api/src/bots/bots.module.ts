import { Module } from '@nestjs/common';
import { StudioBotsController } from './bots.controller';
import { BotsService } from './bots.service';

@Module({
  controllers: [StudioBotsController],
  providers: [BotsService],
  exports: [BotsService],
})
export class BotsModule {}
