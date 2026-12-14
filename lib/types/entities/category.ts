export interface Category {
  id: string
  name: string
  description: string
  icon: string
  color: string
  isActive: boolean
  order: number
  createdAt: string
  updatedAt: string
  // Computed fields for frontend
  displayName?: string
  count?: number
}
