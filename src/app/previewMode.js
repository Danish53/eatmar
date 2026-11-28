export const staticPreview = import.meta.env.MODE === 'static-preview'
export const previewFixtures = import.meta.env.DEV || staticPreview
