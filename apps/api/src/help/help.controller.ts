import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { HelpService } from './help.service';

@Controller('help')
export class HelpController {
  constructor(private readonly help: HelpService) {}

  @Get('categories')
  categories() {
    return this.help.categories();
  }

  @Get('articles')
  articles(@Query('category') categorySlug?: string) {
    return this.help.articles(categorySlug);
  }

  @Get('articles/:slug')
  async article(@Param('slug') slug: string) {
    const article = await this.help.articleBySlug(slug);
    if (!article) throw new NotFoundException('Help article not found.');
    return article;
  }
}
