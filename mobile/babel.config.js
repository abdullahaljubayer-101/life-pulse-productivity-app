module.exports = (api) => {
  const isTest = api.env("test");
  return {
    presets: [["babel-preset-expo", { jsxImportSource: "nativewind" }], "nativewind/babel"],
    // Metro understands "import()" in the middle of the code. Jest needs it changed first.
    plugins: isTest ? ["@babel/plugin-transform-dynamic-import"] : [],
  };
};
