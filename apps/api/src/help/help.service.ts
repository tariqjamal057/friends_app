import { Injectable } from '@nestjs/common';
import type { HelpArticleDto, HelpCategoryDto } from '@friend-live/contracts';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class HelpService {
  constructor(private readonly prisma: PrismaService) {}

  async categories(): Promise<HelpCategoryDto[]> {
    const items = await this.prisma.helpCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      include: { articles: { where: { active: true }, select: { id: true } } },
    });
    return items.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      sortOrder: c.sortOrder,
      articleCount: c.articles.length,
    }));
  }

  async articles(categorySlug?: string) {
    const items = await this.prisma.helpArticle.findMany({
      where: { active: true, ...(categorySlug ? { category: { slug: categorySlug } } : {}) },
      orderBy: { title: 'asc' },
      include: { category: { select: { name: true } } },
    });
    return items.map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      categoryId: a.categoryId,
      categoryName: a.category.name,
    }));
  }

  async articleBySlug(slug: string): Promise<HelpArticleDto | null> {
    const a = await this.prisma.helpArticle.findFirst({
      where: { slug, active: true },
      include: { category: { select: { name: true } } },
    });
    if (!a) return null;
    return {
      id: a.id,
      title: a.title,
      slug: a.slug,
      categoryId: a.categoryId,
      categoryName: a.category.name,
      body: a.body,
      updatedAt: a.updatedAt.toISOString(),
    };
  }
}
