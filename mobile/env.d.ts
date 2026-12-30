/// <reference types="expo/types" />
/// <reference types="nativewind/types" />

/** Metro turns a font file into a number, and React Native finds the file by it. */
declare module "*.ttf" {
  const file: number;
  export default file;
}
