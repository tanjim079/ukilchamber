import { useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "../../hooks/useTranslation"

export const ProfileButton = ({ user, link, logout }) => {

const [open,setOpen] = useState(false)
const { t } = useTranslation()

return (

<div className="relative">

<button
onClick={()=>setOpen(!open)}
aria-label={t("accountMenu")}
aria-expanded={open}
className="flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white font-bold"
>

{user?.email?.charAt(0).toUpperCase()}

</button>


{open && (

<div className="absolute right-0 mt-2 w-48 bg-white shadow-lg rounded-md border">

<div className="px-4 py-2 text-sm text-gray-700 border-b">

{user?.email}

</div>


{link && <Link
to={link.path}
className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
>

{link.name}

</Link>}


<button
onClick={logout}
className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
>

{t("logout")}

</button>

</div>

)}

</div>

)

}