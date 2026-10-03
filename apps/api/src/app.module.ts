import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule as NestScheduleModule } from '@nestjs/schedule';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { BotsModule } from './bots/bots.module';
import { CreatorContentModule } from './creator-content/creator-content.module';
import { CreatorFeedModule } from './creator-feed/creator-feed.module';
import { CreatorGoalModule } from './creator-goal/creator-goal.module';
import { CallsModule } from './calls/calls.module';
import { ChatModule } from './chat/chat.module';
import { ChatRequestsModule } from './chat-requests/chat-requests.module';
import { EventsModule } from './events/events.module';
import { GiftsModule } from './gifts/gifts.module';
import { HelpModule } from './help/help.module';
import { LiveModeModule } from './live-mode/live-mode.module';
import { MediaModule } from './media/media.module';
import { MembershipsModule } from './memberships/memberships.module';
import { MessagesModule } from './messages/messages.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentsModule } from './payments/payments.module';
import { PresenceModule } from './presence/presence.module';
import { ReferralModule } from './referral/referral.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { ReportsModule } from './reports/reports.module';
import { ScheduleModule } from './schedule/schedule.module';
import { SessionsModule } from './sessions/sessions.module';
import { StorageModule } from './storage/storage.module';
import { StreamsModule } from './streams/streams.module';
import { StudioModule } from './studio/studio.module';
import { SupportModule } from './support/support.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';
import { UploadsModule } from './uploads/uploads.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    NestScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    AuditModule,
    MediaModule,
    LiveModeModule,
    PresenceModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    CreatorContentModule,
    CreatorFeedModule,
    CreatorGoalModule,
    BotsModule,
    ReferralModule,
    StreamsModule,
    StudioModule,
    ScheduleModule,
    CallsModule,
    ChatModule,
    ChatRequestsModule,
    EventsModule,
    AdminModule,
    WalletModule,
    PaymentsModule,
    GiftsModule,
    SessionsModule,
    MembershipsModule,
    MessagesModule,
    NotificationsModule,
    ReportsModule,
    HelpModule,
    SupportModule,
    StorageModule,
    UploadsModule,
  ],
})
export class AppModule {}
