import { Module } from '@nestjs/common';
import { ReferralController, StudioReferralController } from './referral.controller';
import { ReferralService } from './referral.service';

@Module({
  controllers: [ReferralController, StudioReferralController],
  providers: [ReferralService],
  exports: [ReferralService],
})
export class ReferralModule {}
