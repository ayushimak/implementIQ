using implementiq from '../db/schema';

service VendorService {
  entity Vendors as projection on implementiq.Vendors;

  type Issue {
    vendorID   : String;
    field      : String;
    rule       : String;
    severity   : String;
    message    : String;
    suggestion : String;
  }

  type ValidationResult {
    total      : Integer;
    issueCount : Integer;
    cleanCount : Integer;
    readiness  : Integer;
    issues     : array of Issue;
  }

  type Suggestion {
    vendorID    : String;
    field       : String;
    suggestion  : String;
    explanation : String;
  }

  function validate() returns ValidationResult;
  action suggestFix(vendorID : String, field : String) returns Suggestion;
}