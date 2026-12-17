namespace implementiq;

entity Vendors {
  key ID  : String(10);
  name    : String(100);
  gstin   : String(15);
  ifsc    : String(11);
  city    : String(60);
  email   : String(100);
}