/* Legacy location metadata is preserved for backups and old history, but stock
   is now managed as one general balance. Old entry points lead to that view. */
const storageRecord=key=>all('stockPlace').find(p=>p.key===key);
const stockPlaceName=key=>storageRecord(key)?.name||key||'Allgemeiner Lagerbestand';
function showStorageStock(){go({v:'inventory',tab:'stock'})}
const editStoragePlace=showStorageStock;
const editStockTransfer=showStorageStock;
const placeReceive=()=>editStockProduct();
