import { Module } from '@nestjs/common';
import { EventsGateway } from './events.gateway';
import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';
import { GiftsModule } from '../gifts/gifts.module';
import { MediaModule } from '../media/media.module';
import { ReportsModule } from '../reports/reports.module';

@Module({
  imports: [AuthModule, ChatModule, MediaModule, GiftsModule, ReportsModule],
  providers: [EventsGateway],
  exports: [EventsGateway],
})
export class EventsModule {}
