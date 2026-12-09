import { cn } from '@/lib/utils';
import { recipeSurfaceClass } from '@/components/recipes/recipe-dialog';

// Floating notice at the top center, shared by the success toast (issue #53) and the update prompt (issue #19).
export const toastRegionClass = 'fixed inset-x-0 top-4 z-50 flex justify-center px-4';
export const toastCardClass = cn(recipeSurfaceClass, 'flex max-w-[calc(100vw-2rem)] items-center gap-2 px-4 py-2.5 text-sm font-medium wrap-anywhere');
export const toastEnterClass = 'animate-in slide-in-from-top-[calc(100%+1rem)] duration-300 ease-out';
