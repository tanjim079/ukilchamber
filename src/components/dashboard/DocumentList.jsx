import { useEffect,useState } from "react"
import { supabase } from "../../services/supabaseClient"
import { useTranslation } from "../../hooks/useTranslation"
import { openDocument } from "../../services/documentService"
import StatusMessage from "../common/StatusMessage"

const DocumentList = () => {

  const { t } = useTranslation()
  const [loadError, setLoadError] = useState(false)

const [openError,setOpenError] = useState(false)
const [documents,setDocuments] = useState([])

useEffect(()=>{

loadDocuments()

},[])

async function loadDocuments(){

setLoadError(false)

const { data:userData } = await supabase.auth.getUser()
const lawyerId = userData.user?.id

const { data, error } = await supabase
.from("documents")
.select("*")
.eq("lawyer_id",lawyerId)
.order("created_at",{ascending:false})

if(error){
console.error(error)
setLoadError(true)
return
}

setDocuments(data || [])

}

async function download(doc){

setOpenError(false)

try{
await openDocument(doc,doc.file_name)
}catch(err){
console.error(err)
setOpenError(true)
}

}

if(loadError)
return <StatusMessage onRetry={loadDocuments}>{t("loadFailed")}</StatusMessage>

return(

<div>

<h2 className="text-xl font-semibold mb-4">
Client Documents
</h2>

{openError && <StatusMessage className="mb-4">{t("documentNotOpened")}</StatusMessage>}

<table className="w-full border">

<thead className="bg-gray-100">

<tr>

<th className="p-2 border">File</th>
<th className="p-2 border">Uploaded By</th>
<th className="p-2 border">Date</th>
<th className="p-2 border">Download</th>

</tr>

</thead>

<tbody>

{documents.map(doc => (

<tr key={doc.id}>

<td className="p-2 border">
{doc.file_name}
</td>

<td className="p-2 border">
{doc.uploaded_by}
</td>

<td className="p-2 border">
{new Date(doc.created_at).toLocaleDateString()}
</td>

<td className="p-2 border">

<button
type="button"
onClick={()=>download(doc)}
className="inline-block py-2 text-blue-600 underline"
>
Download
</button>

</td>

</tr>

))}

</tbody>

</table>

</div>

)

}

export default DocumentList
