import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

/** 사진 찍기(카메라) 또는 고르기(앨범). 취소하면 빈 배열. */
export async function pickPhotos(from: 'camera' | 'library', multiple = true): Promise<string[]> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
  if (from === 'camera' && Platform.OS !== 'web') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) {
      Alert.alert('카메라 권한이 필요해요', '설정에서 맡김 사장님의 카메라 사용을 켜 주세요.');
      return [];
    }
    const r = await ImagePicker.launchCameraAsync(opts);
    return r.canceled ? [] : r.assets.map((a) => a.uri);
  }
  const r = await ImagePicker.launchImageLibraryAsync({ ...opts, allowsMultipleSelection: multiple, selectionLimit: multiple ? 10 : 1 });
  return r.canceled ? [] : r.assets.map((a) => a.uri);
}
