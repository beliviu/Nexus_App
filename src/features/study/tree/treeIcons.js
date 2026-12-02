import { Bookmark, BookOpen, Lightbulb, Shapes, Sigma, Workflow } from 'lucide-react'

export const typeIcons = {
  concept: Lightbulb,
  definition: BookOpen,
  formula: Sigma,
  example: Shapes,
  process: Workflow,
  reference: Bookmark,
}

export const typeIcon = (type) => typeIcons[type] ?? Lightbulb
