import { Module } from '@nestjs/common';
import { StreamsController } from './streams.controller';
import { StreamsService } from './streams.service';
import { MediaModule } from '../media/media.module';
import { WalletModule } from '../wallet/wallet.module';

@Module({
  imports: [MediaModule, WalletModule],
  controllers: [StreamsController],
  providers: [StreamsService],
  exports: [StreamsService],
})
export class StreamsModule {}
