import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Document, Prisma } from '@prisma/client';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async document(
    documentWhereUniqueInput: Prisma.DocumentWhereUniqueInput,
  ): Promise<Document | null> {
    return this.prisma.document.findUnique({
      where: documentWhereUniqueInput,
      include: {
        author: true,
      },
    });
  }

  async documents(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.DocumentWhereUniqueInput;
    where?: Prisma.DocumentWhereInput;
    orderBy?: Prisma.DocumentOrderByWithRelationInput;
  }): Promise<Document[]> {
    const { skip, take, cursor, where, orderBy } = params;
    return this.prisma.document.findMany({
      skip,
      take,
      cursor,
      where,
      orderBy,
      include: {
        author: true,
      },
    });
  }

  async createDocument(
    data: Prisma.DocumentUncheckedCreateInput,
  ): Promise<Document> {
    return this.prisma.document.create({
      data,
      include: {
        author: true,
      },
    });
  }

  async updateDocument(params: {
    where: Prisma.DocumentWhereUniqueInput;
    data: Prisma.DocumentUncheckedUpdateInput;
  }): Promise<Document> {
    const { data, where } = params;
    return this.prisma.document.update({
      data,
      where,
      include: {
        author: true,
      },
    });
  }

  async deleteDocument(
    where: Prisma.DocumentWhereUniqueInput,
  ): Promise<Document> {
    return this.prisma.document.delete({
      where,
    });
  }
}
