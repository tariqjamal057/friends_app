import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.category.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /** Categories with their active subcategories nested — powers the Discover sidebar. */
  async tree() {
    const [categories, subs] = await Promise.all([
      this.prisma.category.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.subcategory.findMany({
        where: { active: true, category: { active: true } },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);
    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      icon: c.icon,
      accentColor: c.accentColor,
      sortOrder: c.sortOrder,
      active: c.active,
      subcategories: subs
        .filter((s) => s.categoryId === c.id)
        .map((s) => ({ id: s.id, name: s.name, slug: s.slug, sortOrder: s.sortOrder, active: s.active })),
    }));
  }
}
