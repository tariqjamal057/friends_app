import { Global, Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { LiveModeService } from './live-mode.service';

// Prisma/Presence/Redis modules are global; Media must be imported explicitly.
@Global()
@Module({
  imports: [MediaModule],
  providers: [LiveModeService],
  exports: [LiveModeService],
})
export class LiveModeModule {}
