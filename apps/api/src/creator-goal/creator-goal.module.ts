import { Module } from '@nestjs/common';
import { CreatorGoalController } from './creator-goal.controller';
import { CreatorGoalService } from './creator-goal.service';
import { WalletModule } from '../wallet/wallet.module';

@Module({
  imports: [WalletModule],
  controllers: [CreatorGoalController],
  providers: [CreatorGoalService],
  exports: [CreatorGoalService],
})
export class CreatorGoalModule {}