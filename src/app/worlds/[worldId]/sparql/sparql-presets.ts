import type { WorldsApiError } from "@/lib/refused-write";

/** SPARQL JSON results, a mutation acknowledgement, or an API error. */
export type SparqlResponse = {
  boolean?: boolean;
  message?: string;
  ok?: boolean;
  success?: boolean;
  status?: string;
  head?: { vars?: string[] };
  results?: {
    bindings?: Array<Record<string, { value: unknown; type: string }>>;
  };
  error?: WorldsApiError;
};

export const PRESET_QUERIES = [
  {
    name: "Insert sample triples",
    query: `PREFIX ex: <http://example.org/>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

INSERT DATA {
  ex:Agent1 rdf:type ex:Agent ;
            ex:status "Active" ;
            ex:name "Wazoo Bot" .
}`,
  },
  {
    name: "Select all triples",
    query: `SELECT ?s ?p ?o WHERE {
  ?s ?p ?o .
} LIMIT 100`,
  },
  {
    name: "Find type definitions",
    query: `PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

SELECT ?subject ?type WHERE {
  ?subject rdf:type ?type .
} LIMIT 50`,
  },
  {
    name: "Ask check status",
    query: `PREFIX ex: <http://example.org/>

ASK WHERE {
  ?agent ex:status "Active" .
}`,
  },
  {
    name: "Delete sample triples",
    query: `PREFIX ex: <http://example.org/>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

DELETE DATA {
  ex:Agent1 rdf:type ex:Agent ;
            ex:status "Active" ;
            ex:name "Wazoo Bot" .
}`,
  },
  {
    name: "Add a sample SHACL shape",
    query: `PREFIX ex: <http://example.org/>
PREFIX sh: <http://www.w3.org/ns/shacl#>

INSERT DATA {
  GRAPH <https://schema.wazoo.dev/ShapesGraph> {
    ex:AgentShape a sh:NodeShape ;
      sh:targetClass ex:Agent ;
      sh:property ex:AgentNameShape .
    ex:AgentNameShape sh:path ex:name ;
      sh:minCount 1 ;
      sh:message "An agent needs a name." .
  }
}`,
  },
  {
    name: "Select SHACL shapes",
    // Worlds enforces shapes at both addresses. Older worlds use the first one.
    query: `SELECT ?s ?p ?o WHERE {
  VALUES ?graph {
    <https://wazoo.dev/ns/worlds#shapes>
    <https://schema.wazoo.dev/ShapesGraph>
  }
  GRAPH ?graph { ?s ?p ?o }
}`,
  },
  {
    name: "Delete the sample SHACL shape",
    query: `PREFIX ex: <http://example.org/>
PREFIX sh: <http://www.w3.org/ns/shacl#>

DELETE DATA {
  GRAPH <https://schema.wazoo.dev/ShapesGraph> {
    ex:AgentShape a sh:NodeShape ;
      sh:targetClass ex:Agent ;
      sh:property ex:AgentNameShape .
    ex:AgentNameShape sh:path ex:name ;
      sh:minCount 1 ;
      sh:message "An agent needs a name." .
  }
  GRAPH <https://wazoo.dev/ns/worlds#shapes> {
    ex:AgentShape a sh:NodeShape ;
      sh:targetClass ex:Agent ;
      sh:property ex:AgentNameShape .
    ex:AgentNameShape sh:path ex:name ;
      sh:minCount 1 ;
      sh:message "An agent needs a name." .
  }
}`,
  },
];
