"use client";

import React from "react";
import { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  title: string;
  description: string;
  icon: LucideIcon;
  actionText?: string;
  onActionClick?: () => void;
}

export default function EmptyState({
  title,
  description,
  icon: Icon,
  actionText,
  onActionClick,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 md:p-16 rounded-2xl bg-slate-900/50 border border-slate-800/80 backdrop-blur-md max-w-lg mx-auto shadow-2xl shadow-slate-950/20 transition-all duration-300 hover:border-slate-800">
      {/* Animated Icon Container */}
      <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-6 shadow-inner animate-pulse">
        <Icon className="w-8 h-8 text-indigo-400" />
      </div>

      {/* Content */}
      <h3 className="text-xl font-bold text-slate-100 mb-2 leading-snug">{title}</h3>
      <p className="text-sm text-slate-400 mb-6 leading-relaxed max-w-sm">
        {description}
      </p>

      {/* Call to Action Button */}
      {actionText && onActionClick && (
        <Button
          onClick={onActionClick}
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 py-2.5 rounded-xl shadow-lg shadow-indigo-600/20 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
        >
          {actionText}
        </Button>
      )}
    </div>
  );
}
