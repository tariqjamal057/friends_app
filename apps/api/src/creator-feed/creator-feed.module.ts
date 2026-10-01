import { Module } from '@nestjs/common';
import { CreatorFeedController, StudioFeedController } from './creator-feed.controller';
import { CreatorFeedService } from './creator-feed.service';

@Module({
  controllers: [CreatorFeedController, StudioFeedController],
  providers: [CreatorFeedService],
  exports: [CreatorFeedService],
})
export class CreatorFeedModule {}
