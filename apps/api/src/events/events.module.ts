import { Module } from '@nestjs/common';
import { EventsGateway } from './events.gateway';
import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';
import { GiftsModule } from '../gifts/gifts.module';
import { MediaModule } from '../media/media.module';
import { ReportsModule } from '../reports/reports.module';
import { StreamsModule } from '../streams/streams.module';

@Module({
  imports: [AuthModule, ChatModule, MediaModule, GiftsModule, ReportsModule, StreamsModule],
  providers: [EventsGateway],
  exports: [EventsGateway],
})
export class EventsModule {}
