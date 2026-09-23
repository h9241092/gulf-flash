declare module "opencc-js" {
  export function Converter(options: {
    from: "cn" | "hk" | "jp" | "t" | "tw" | "twp";
    to: "cn" | "hk" | "jp" | "t" | "tw" | "twp";
  }): (text: string) => string;
}
