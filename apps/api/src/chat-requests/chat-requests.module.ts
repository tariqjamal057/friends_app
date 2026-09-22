import { Module } from '@nestjs/common';
import { ChatRequestsController } from './chat-requests.controller';
import { ChatRequestsService } from './chat-requests.service';
import { MessagesModule } from '../messages/messages.module';

@Module({
  imports: [MessagesModule],
  controllers: [ChatRequestsController],
  providers: [ChatRequestsService],
  exports: [ChatRequestsService],
})
export class ChatRequestsModule {}
