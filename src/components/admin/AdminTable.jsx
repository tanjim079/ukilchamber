import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import Pagination from "../common/Pagination";
import StatusMessage from "../common/StatusMessage";

// One page of a list with its loading, empty and error states and a pager.
// load({ number, size }) gives { rows, total }; columns: [translation key, render(row)]
const AdminTable = ({ name, load, columns, rowKey = "id", emptyText, number, size, onPage, onSize }) => {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", ...name, number, size],
    queryFn: () => load({ number, size }),
    placeholderData: keepPreviousData, // no flicker between pages
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;
  if (isError) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;
  // Past the last page there are no rows, and so no total either.
  if (data.rows.length === 0 && number > 1)
    return <button type="button" onClick={() => onPage(1)} className="text-blue-600 underline">{t("firstPage")}</button>;
  if (data.rows.length === 0) return <StatusMessage type="info">{emptyText}</StatusMessage>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>{columns.map(([key]) => <th key={key} className="p-3 text-left whitespace-nowrap">{t(key)}</th>)}</tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row[rowKey]} className="border-t hover:bg-gray-50">
                {columns.map(([key, render]) => <td key={key} className="p-3 align-top">{render(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        currentPage={number}
        totalPages={Math.ceil(data.total / size)}
        totalItems={data.total}
        pageSize={size}
        onPageChange={onPage}
        onPageSizeChange={onSize}
      />
    </>
  );
};

export default AdminTable;
