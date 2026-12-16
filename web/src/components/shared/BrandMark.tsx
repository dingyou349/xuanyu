import inkIcon from "../../../public/icon.svg?inline";
import paperIcon from "../../../public/icon-light.svg?inline";

/** The adjacent text or the enclosing control supplies the accessible name. */
export function BrandMark() {
  return <>
    <img className="xy-brand-mark" data-xuanyu-icon-scheme="dark" src={inkIcon} width={30} height={30} alt="" />
    <img className="xy-brand-mark" data-xuanyu-icon-scheme="light" src={paperIcon} width={30} height={30} alt="" />
  </>;
}
