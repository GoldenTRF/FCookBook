import { useContext } from 'react';
import { NewsIndicatorContext } from '../contexts/NewsIndicatorContext';

export function useNewsIndicator() {
    return useContext(NewsIndicatorContext);
}
