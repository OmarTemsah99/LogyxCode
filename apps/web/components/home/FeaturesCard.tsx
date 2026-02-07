import React from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface FeaturesCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  className?: string;
}

const FeaturesCard = ({
  title,
  description,
  icon,
  className,
}: FeaturesCardProps) => {
  return (
    <Card
      className={cn(
        'group relative overflow-hidden transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl hover:shadow-primary/10 border-primary/10 bg-white/5 backdrop-blur-sm',
        className,
      )}
    >
      <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

      <CardHeader className="relative z-10 pb-2">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          {icon}
        </div>
        <CardTitle className="text-xl font-bold tracking-tight">
          {title}
        </CardTitle>
      </CardHeader>

      <CardContent className="relative z-10">
        <CardDescription className="text-base leading-relaxed text-muted-foreground/80 group-hover:text-muted-foreground transition-colors">
          {description}
        </CardDescription>
      </CardContent>

      {/* Decorative pulse effect on hover */}
      <div className="absolute -right-4 -bottom-4 h-24 w-24 rounded-full bg-primary/5 blur-3xl group-hover:bg-primary/10 transition-colors duration-500" />
    </Card>
  );
};

export default FeaturesCard;
