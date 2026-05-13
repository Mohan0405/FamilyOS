import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

/** Opens the native file picker, returns CSV text or null if cancelled. */
export async function pickCSVFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const uri = result.assets[0]?.uri;
  if (!uri) return null;
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}
