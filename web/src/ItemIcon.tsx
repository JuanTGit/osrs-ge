import { getImageUrl } from "../../client/page.js";

// An item's picture on the wiki. It keeps its space while loading, or if the
// wiki has no picture.
export function ItemIcon({ file }: { file: string }) {
	return (
		<span className="icon">
			<img
				src={getImageUrl(file)}
				alt="" // the name is always next to it
				onError={(event) => {
					event.currentTarget.style.visibility = "hidden";
				}}
			/>
		</span>
	);
}
