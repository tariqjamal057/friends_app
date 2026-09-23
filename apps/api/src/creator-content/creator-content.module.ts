import { Module } from '@nestjs/common';
import { CreatorContentController, StudioContentController } from './creator-content.controller';
import { CreatorContentService } from './creator-content.service';

@Module({
  controllers: [CreatorContentController, StudioContentController],
  providers: [CreatorContentService],
  exports: [CreatorContentService],
})
export class CreatorContentModule {}
