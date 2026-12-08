import { Platform } from 'react-native';

export interface PickedImage {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
}

/** Adds a picked photo to multipart form data (React Native file object, or real bytes on web). */
export async function appendImage(form: FormData, field: string, image: PickedImage, fallbackName = 'photo') {
  const type = image.mimeType ?? 'image/jpeg';
  const name = image.fileName ?? `${fallbackName}.${type.split('/')[1] ?? 'jpg'}`;
  if (Platform.OS === 'web') {
    form.append(field, await (await fetch(image.uri)).blob(), name);
  } else {
    form.append(field, { uri: image.uri, name, type } as unknown as Blob);
  }
}
