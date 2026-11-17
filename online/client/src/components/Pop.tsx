/** The collage behind the pop screens: pink, blue and yellow shards, the detective, the skyline and halftone dots. */
export function PopBackdrop() {
  return (
    <div className="pop-backdrop" aria-hidden>
      <div className="pop-shard pink-a" />
      <div className="pop-shard blue-a" />
      <div className="pop-shard pink-b" />
      <div className="pop-shard blue-b" />
      <div className="pop-shard yellow-a" />
      <div className="pop-halftone" />
      <img src="/pop/detective.png" alt="" className="pop-detective" draggable={false} />
      <img src="/pop/slashes.png" alt="" className="pop-slashes" draggable={false} />
      <img src="/pop/skyline.png" alt="" className="pop-skyline" draggable={false} />
      <img src="/pop/telephone.png" alt="" className="pop-phone" draggable={false} />
      <img src="/pop/shield.png" alt="" className="pop-shield" draggable={false} />
    </div>
  );
}
