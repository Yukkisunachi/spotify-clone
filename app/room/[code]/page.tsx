import Header from "@/components/Header";
import RoomClient from "@/components/RoomClient";

export const revalidate = 0;

export default function RoomPage({
  params,
  searchParams,
}: {
  params: { code: string };
  searchParams: { host?: string };
}) {
  return (
    <div className="bg-neutral-900 rounded-lg h-full w-full overflow-hidden overflow-y-auto">
      <Header className="from-neutral-900">
        <div className="mb-2">
          <h1 className="text-white text-3xl font-semibold">Listen Together</h1>
        </div>
      </Header>
      <RoomClient
        code={params.code.toUpperCase()}
        isHost={searchParams.host === "1"}
      />
    </div>
  );
}