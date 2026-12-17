"""Mağaza adı qaydası.

products.company_id boşdursa (NULL), məhsul saytın öz mağazasına aiddir: "Ağ çiçəyim".
company_id dolu və şirkət təsdiqlənibsə, məhsul həmin şirkətə aiddir və şirkətin adı göstərilir.
Saytın öz mağazasının adını BackEnd/.env faylında HOUSE_STORE_NAME ilə dəyişmək olar.
"""
import os

DEFAULT_HOUSE_STORE_NAME = "Ağ çiçəyim"
HOUSE_STORE_NAME = (os.getenv("HOUSE_STORE_NAME") or "").strip() or DEFAULT_HOUSE_STORE_NAME
